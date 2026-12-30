import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {type DownloadItem, type Session, shell, type WebContents} from 'electron';

const DETERMINING_FILENAME_TIMEOUT_MS = 15_000;
const SW_WAKE_GRACE_MS = 120;
const WINDOWS_INVALID_CHARS = /[<>:"|?*]/;

function hasInvalidFilenameChars(segment: string): boolean {
  if (WINDOWS_INVALID_CHARS.test(segment)) return true;
  for (let i = 0; i < segment.length; i++) {
    if (segment.charCodeAt(i) < 0x20) return true;
  }
  return false;
}

export interface ChromeDownloadSuggestion {
  filename?: string;
  conflictAction?: 'uniquify' | 'overwrite' | 'prompt';
}

export interface ChromeDownloadItemData {
  id: number;
  url: string;
  finalUrl: string;
  referrer: string;
  filename: string;
  incognito: boolean;
  danger: string;
  mime: string;
  startTime: string;
  endTime?: string;
  totalBytes: number;
  fileSize: number;
  bytesReceived: number;
  state: 'in_progress' | 'interrupted' | 'complete';
  paused: boolean;
  canResume: boolean;
  exists: boolean;
  error?: string;
  byExtensionId?: string;
  byExtensionName?: string;
}

export interface WillDownloadInterceptOptions {
  getDownloadLocation: () => string;
  resolveUniqueFilename: (dir: string, filename: string) => string;
  behavior: 'ask' | 'default';
}

export interface WillDownloadDecision {
  cancelledByExtension: boolean;
  suggestedFilename?: string;
  conflictAction?: 'uniquify' | 'overwrite' | 'prompt';
  holdingSavePath: string;
}

export interface WillDownloadInterceptResult {
  intercepted: boolean;
  downloadId?: number;
  holdingSavePath?: string;
  decision?: Promise<WillDownloadDecision>;
}

export interface DownloadsBridgeHost {
  hasDownloadListenersOrPermission: (session: Session) => boolean;
  wakeDownloadExtensions: (session: Session) => Promise<void>;
  getDeterminingFilenameSubscribers: (session: Session) => Array<{
    key: string;
    extensionId: string;
    dispatch: (downloadItem: ChromeDownloadItemData, token: string) => void;
  }>;
  emitDownloadEvent: (eventName: string, ...args: any[]) => void;
  getExtensionName: (extensionId: string) => string | undefined;
  getDefaultDownloadDir: () => string;
}

interface TrackedDownload {
  data: ChromeDownloadItemData;
  item?: DownloadItem;
  holdingSavePath?: string;
  finalSavePath?: string;
  cancelledByExtension: boolean;
  erased: boolean;
  onEarlyCancel?: () => void;
}

interface PendingDownloadRequest {
  url: string;
  extensionId: string;
  extensionName?: string;
  filename?: string;
  conflictAction?: 'uniquify' | 'overwrite' | 'prompt';
  resolve: (downloadId: number) => void;
  timer: NodeJS.Timeout;
}

interface PendingSuggestionToken {
  downloadId: number;
  resolve: (suggestion: ChromeDownloadSuggestion | null) => void;
}

/**
 * Validates and normalizes an extension-suggested download filename.
 * Rejects path traversal ("..", ".", leading slashes, drive prefixes, control chars) —
 * notably Mister Download Manager calls `suggest({filename: "..", conflictAction: "uniquify"})`
 * as a Chromium no-op to decline taking over the filename.
 */
export function sanitizeSuggestedFilename(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '.' || trimmed === '..') return null;
  if (path.isAbsolute(trimmed) || /^[a-zA-Z]:/.test(trimmed) || trimmed.startsWith('/') || trimmed.startsWith('\\')) {
    return null;
  }

  const rawSegments = trimmed.split(/[\\/]+/);
  if (rawSegments.length === 0) return null;

  const cleanSegments: string[] = [];
  for (const seg of rawSegments) {
    if (!seg || seg === '.' || seg === '..') return null;
    if (hasInvalidFilenameChars(seg)) return null;
    cleanSegments.push(seg);
  }

  return cleanSegments.length > 0 ? path.join(...cleanSegments) : null;
}

function unlinkQuietly(filePath?: string): void {
  if (!filePath) return;
  void fs.promises.unlink(filePath).catch(() => {});
}

function mapElectronState(state: string): 'in_progress' | 'interrupted' | 'complete' {
  if (state === 'completed') return 'complete';
  if (state === 'cancelled' || state === 'interrupted') return 'interrupted';
  return 'in_progress';
}

/**
 * Bridges Electron's `session.on('will-download')` with the Chrome `chrome.downloads` API
 * (`onCreated`, `onDeterminingFilename` with async `suggest`, `onChanged`, `cancel`, `search`, etc.).
 */
export default class ChromeDownloadsBridge {
  private readonly host: DownloadsBridgeHost;
  private readonly downloads = new Map<number, TrackedDownload>();
  private readonly pendingTokens = new Map<string, PendingSuggestionToken>();
  private readonly pendingExtensionDownloads: PendingDownloadRequest[] = [];
  private nextDownloadId = 1;

  constructor(host: DownloadsBridgeHost) {
    this.host = host;
  }

  /**
   * Called synchronously inside `session.on('will-download')`.
   * If any enabled extension uses `chrome.downloads`, synchronously pauses `item`, assigns a safe
   * holding path (required synchronously by Electron), and returns an async decision promise.
   */
  public interceptWillDownload(
    item: DownloadItem,
    webContents: WebContents,
    options: WillDownloadInterceptOptions,
  ): WillDownloadInterceptResult {
    const ses = webContents.session;
    const urlChain = item.getURLChain();
    const initialUrl = urlChain[0] || item.getURL();
    const finalUrl = item.getURL();

    // Match downloads initiated programmatically via chrome.downloads.download()
    const extReqIdx = this.pendingExtensionDownloads.findIndex(req => req.url === initialUrl || req.url === finalUrl);
    const extReq = extReqIdx >= 0 ? this.pendingExtensionDownloads.splice(extReqIdx, 1)[0] : undefined;

    const shouldIntercept = Boolean(extReq) || this.host.hasDownloadListenersOrPermission(ses);
    if (!shouldIntercept) {
      return {intercepted: false};
    }

    const downloadId = this.nextDownloadId++;
    const rawFilename = item.getFilename() || 'download';
    const downloadDir = options.getDownloadLocation();

    let holdingSavePath: string;
    try {
      fs.mkdirSync(downloadDir, {recursive: true});
      const uniqueName = options.resolveUniqueFilename(downloadDir, rawFilename);
      holdingSavePath = path.join(downloadDir, uniqueName);
    } catch {
      const safeBase =
        path
          .basename(rawFilename)
          .replace(WINDOWS_INVALID_CHARS, '_')
          .split('')
          .map(ch => (ch.charCodeAt(0) < 0x20 ? '_' : ch))
          .join('') || 'download';
      holdingSavePath = path.join(os.tmpdir(), `lynxhub-dl-${downloadId}-${safeBase}`);
    }

    // Electron requires setSavePath() synchronously inside will-download to suppress native prompts
    item.setSavePath(holdingSavePath);
    item.pause();

    let referrer = '';
    try {
      if (!webContents.isDestroyed()) {
        const pageUrl = webContents.getURL();
        if (pageUrl && /^https?:/i.test(pageUrl)) {
          referrer = pageUrl;
        }
      }
    } catch {
      // Ignored
    }

    const totalBytes = item.getTotalBytes();
    const startMs = item.getStartTime() > 0 ? item.getStartTime() * 1000 : Date.now();

    const data: ChromeDownloadItemData = {
      id: downloadId,
      url: initialUrl,
      finalUrl,
      referrer,
      filename: rawFilename,
      incognito: false,
      danger: 'safe',
      mime: item.getMimeType() || '',
      startTime: new Date(startMs).toISOString(),
      totalBytes: totalBytes > 0 ? totalBytes : -1,
      fileSize: totalBytes > 0 ? totalBytes : -1,
      bytesReceived: item.getReceivedBytes(),
      state: mapElectronState(item.getState()),
      paused: item.isPaused(),
      canResume: item.canResume(),
      exists: true,
      byExtensionId: extReq?.extensionId,
      byExtensionName: extReq?.extensionName,
    };

    const tracked: TrackedDownload = {
      data,
      item,
      holdingSavePath,
      finalSavePath: holdingSavePath,
      cancelledByExtension: false,
      erased: false,
    };
    this.downloads.set(downloadId, tracked);

    if (extReq) {
      clearTimeout(extReq.timer);
      extReq.resolve(downloadId);
    }

    this.attachDownloadItemListeners(tracked, item);

    const decision = this.runExtensionInterception(tracked, ses, holdingSavePath, extReq);

    return {
      intercepted: true,
      downloadId,
      holdingSavePath,
      decision,
    };
  }

  /**
   * Updates the final saved path once BrowserDownloadManager finalizes (e.g. after Ask dialog or rename).
   */
  public setFinalSavePath(downloadId: number, finalPath: string): void {
    const tracked = this.downloads.get(downloadId);
    if (!tracked) return;
    const prevFilename = tracked.data.filename;
    tracked.finalSavePath = finalPath;
    tracked.data.filename = finalPath;
    if (prevFilename !== finalPath) {
      this.host.emitDownloadEvent('downloads.onChanged', {
        id: downloadId,
        filename: {previous: prevFilename, current: finalPath},
      });
    }
  }

  private attachDownloadItemListeners(tracked: TrackedDownload, item: DownloadItem): void {
    item.on('updated', (_event, state) => {
      const prevState = tracked.data.state;
      const prevPaused = tracked.data.paused;
      const prevCanResume = tracked.data.canResume;

      tracked.data.bytesReceived = item.getReceivedBytes();
      const total = item.getTotalBytes();
      if (total > 0) {
        tracked.data.totalBytes = total;
        tracked.data.fileSize = total;
      }
      tracked.data.paused = item.isPaused();
      tracked.data.canResume = item.canResume();
      tracked.data.state = state === 'interrupted' ? 'interrupted' : 'in_progress';

      const delta: Record<string, any> = {id: tracked.data.id};
      let changed = false;
      if (tracked.data.state !== prevState) {
        delta.state = {previous: prevState, current: tracked.data.state};
        changed = true;
      }
      if (tracked.data.paused !== prevPaused) {
        delta.paused = {previous: prevPaused, current: tracked.data.paused};
        changed = true;
      }
      if (tracked.data.canResume !== prevCanResume) {
        delta.canResume = {previous: prevCanResume, current: tracked.data.canResume};
        changed = true;
      }
      if (changed) {
        this.host.emitDownloadEvent('downloads.onChanged', delta);
      }
    });

    item.once('done', (_event, state) => {
      const prevState = tracked.data.state;
      tracked.data.bytesReceived = item.getReceivedBytes();
      const total = item.getTotalBytes();
      if (total > 0) {
        tracked.data.totalBytes = total;
        tracked.data.fileSize = total;
      }
      tracked.data.paused = false;
      tracked.data.canResume = false;
      tracked.data.endTime = new Date().toISOString();
      tracked.data.state = mapElectronState(state);

      if (state === 'cancelled') {
        tracked.data.error = 'USER_CANCELED';
        tracked.data.exists = false;
        if (tracked.cancelledByExtension) {
          unlinkQuietly(tracked.holdingSavePath);
        }
      } else if (state === 'interrupted') {
        tracked.data.error = 'NETWORK_FAILED';
      } else if (state === 'completed') {
        const finalPath = tracked.finalSavePath || item.getSavePath();
        if (finalPath) {
          const prevFilename = tracked.data.filename;
          tracked.data.filename = finalPath;
          tracked.data.exists = fs.existsSync(finalPath);
          if (prevFilename !== finalPath) {
            this.host.emitDownloadEvent('downloads.onChanged', {
              id: tracked.data.id,
              filename: {previous: prevFilename, current: finalPath},
            });
          }
        }
      }

      const delta: Record<string, any> = {
        id: tracked.data.id,
        endTime: {current: tracked.data.endTime},
      };
      if (tracked.data.state !== prevState) {
        delta.state = {previous: prevState, current: tracked.data.state};
      }
      if (tracked.data.error) {
        delta.error = {current: tracked.data.error};
      }
      this.host.emitDownloadEvent('downloads.onChanged', delta);
    });
  }

  private async runExtensionInterception(
    tracked: TrackedDownload,
    ses: Session,
    holdingSavePath: string,
    extReq?: PendingDownloadRequest,
  ): Promise<WillDownloadDecision> {
    // Wake idle MV3 service workers that declare the `downloads` permission before dispatching events
    await this.host.wakeDownloadExtensions(ses);

    let subscribers = this.host.getDeterminingFilenameSubscribers(ses);
    if (subscribers.length === 0) {
      await new Promise(resolve => setTimeout(resolve, SW_WAKE_GRACE_MS));
      subscribers = this.host.getDeterminingFilenameSubscribers(ses);
    }

    const snapshot = {...tracked.data};
    this.host.emitDownloadEvent('downloads.onCreated', snapshot);

    if (tracked.cancelledByExtension) {
      unlinkQuietly(holdingSavePath);
      return {cancelledByExtension: true, holdingSavePath};
    }

    let suggestedFilename = extReq?.filename ? (sanitizeSuggestedFilename(extReq.filename) ?? undefined) : undefined;
    let conflictAction: 'uniquify' | 'overwrite' | 'prompt' | undefined = extReq?.conflictAction;

    if (subscribers.length > 0) {
      const suggestions = await this.collectDeterminingFilenameSuggestions(tracked, snapshot, subscribers);
      if (tracked.cancelledByExtension) {
        unlinkQuietly(holdingSavePath);
        return {cancelledByExtension: true, holdingSavePath};
      }

      for (const s of suggestions) {
        if (!s) continue;
        const clean = sanitizeSuggestedFilename(s.filename);
        if (clean) {
          suggestedFilename = clean;
          if (s.conflictAction === 'uniquify' || s.conflictAction === 'overwrite' || s.conflictAction === 'prompt') {
            conflictAction = s.conflictAction;
          }
        }
      }
    }

    return {
      cancelledByExtension: tracked.cancelledByExtension,
      suggestedFilename,
      conflictAction,
      holdingSavePath,
    };
  }

  private collectDeterminingFilenameSuggestions(
    tracked: TrackedDownload,
    snapshot: ChromeDownloadItemData,
    subscribers: Array<{
      key: string;
      extensionId: string;
      dispatch: (downloadItem: ChromeDownloadItemData, token: string) => void;
    }>,
  ): Promise<Array<ChromeDownloadSuggestion | null>> {
    return new Promise(resolveAll => {
      const results: Array<ChromeDownloadSuggestion | null> = new Array(subscribers.length).fill(null);
      const tokens: string[] = [];
      let remaining = subscribers.length;
      let done = false;

      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        tracked.onEarlyCancel = undefined;
        for (const tok of tokens) {
          this.pendingTokens.delete(tok);
        }
        resolveAll(results);
      };

      tracked.onEarlyCancel = finish;

      const timer = setTimeout(finish, DETERMINING_FILENAME_TIMEOUT_MS);

      subscribers.forEach((sub, idx) => {
        const token = randomUUID();
        tokens.push(token);
        this.pendingTokens.set(token, {
          downloadId: tracked.data.id,
          resolve: suggestion => {
            results[idx] = suggestion;
            remaining--;
            if (remaining <= 0) {
              finish();
            }
          },
        });

        try {
          sub.dispatch(snapshot, token);
        } catch {
          this.pendingTokens.delete(token);
          remaining--;
          if (remaining <= 0) {
            finish();
          }
        }
      });
    });
  }

  public handleSuggestResponse(token: string, suggestion: ChromeDownloadSuggestion | null | undefined): void {
    const pending = this.pendingTokens.get(token);
    if (!pending) return;
    this.pendingTokens.delete(token);
    pending.resolve(suggestion && typeof suggestion === 'object' ? suggestion : null);
  }

  public async handleApiCall(extensionId: string, ses: Session, fn: string, args: any[]): Promise<any> {
    switch (fn) {
      case '_suggest': {
        const [token, suggestion] = args;
        if (typeof token === 'string') {
          this.handleSuggestResponse(token, suggestion);
        }
        return undefined;
      }
      case 'download': {
        const opts = (args[0] || {}) as {
          url?: string;
          filename?: string;
          conflictAction?: 'uniquify' | 'overwrite' | 'prompt';
        };
        if (!opts.url || typeof opts.url !== 'string') {
          throw new Error('downloads.download requires a valid url');
        }
        return new Promise<number>((resolve, reject) => {
          const timer = setTimeout(() => {
            const idx = this.pendingExtensionDownloads.findIndex(r => r.resolve === resolve);
            if (idx >= 0) this.pendingExtensionDownloads.splice(idx, 1);
            reject(new Error('Download did not start in time'));
          }, 10_000);

          this.pendingExtensionDownloads.push({
            url: opts.url!,
            extensionId,
            extensionName: this.host.getExtensionName(extensionId),
            filename: opts.filename,
            conflictAction: opts.conflictAction,
            resolve,
            timer,
          });

          try {
            ses.downloadURL(opts.url!);
          } catch (err) {
            clearTimeout(timer);
            const idx = this.pendingExtensionDownloads.findIndex(r => r.resolve === resolve);
            if (idx >= 0) this.pendingExtensionDownloads.splice(idx, 1);
            reject(err);
          }
        });
      }
      case 'cancel': {
        const id = Number(args[0]);
        const tracked = this.downloads.get(id);
        if (!tracked) return undefined;
        tracked.cancelledByExtension = true;
        try {
          if (tracked.item && tracked.item.getState() === 'progressing') {
            tracked.item.cancel();
          }
        } catch {
          // Already completed or destroyed
        }
        unlinkQuietly(tracked.holdingSavePath);
        tracked.onEarlyCancel?.();
        return undefined;
      }
      case 'pause': {
        const id = Number(args[0]);
        const tracked = this.downloads.get(id);
        if (tracked?.item && tracked.item.getState() === 'progressing' && !tracked.item.isPaused()) {
          tracked.item.pause();
          tracked.data.paused = true;
          this.host.emitDownloadEvent('downloads.onChanged', {
            id,
            paused: {previous: false, current: true},
          });
        }
        return undefined;
      }
      case 'resume': {
        const id = Number(args[0]);
        const tracked = this.downloads.get(id);
        if (tracked?.item && tracked.item.canResume()) {
          tracked.item.resume();
          tracked.data.paused = false;
          this.host.emitDownloadEvent('downloads.onChanged', {
            id,
            paused: {previous: true, current: false},
          });
        }
        return undefined;
      }
      case 'search': {
        const query = (args[0] || {}) as Record<string, any>;
        return this.queryDownloads(query).map(t => ({...t.data}));
      }
      case 'erase': {
        const query = (args[0] || {}) as Record<string, any>;
        const matches = this.queryDownloads(query);
        const erasedIds: number[] = [];
        for (const t of matches) {
          t.erased = true;
          erasedIds.push(t.data.id);
          this.host.emitDownloadEvent('downloads.onErased', t.data.id);
        }
        return erasedIds;
      }
      case 'removeFile': {
        const id = Number(args[0]);
        const tracked = this.downloads.get(id);
        if (!tracked) return undefined;
        const targetPath = tracked.finalSavePath || tracked.holdingSavePath;
        if (targetPath && fs.existsSync(targetPath)) {
          await fs.promises.unlink(targetPath).catch(() => {});
        }
        const prevExists = tracked.data.exists;
        tracked.data.exists = false;
        if (prevExists) {
          this.host.emitDownloadEvent('downloads.onChanged', {
            id,
            exists: {previous: true, current: false},
          });
        }
        return undefined;
      }
      case 'open': {
        const id = Number(args[0]);
        const tracked = this.downloads.get(id);
        const targetPath = tracked?.finalSavePath || tracked?.holdingSavePath;
        if (targetPath && fs.existsSync(targetPath)) {
          await shell.openPath(targetPath);
        }
        return undefined;
      }
      case 'show': {
        const id = Number(args[0]);
        const tracked = this.downloads.get(id);
        const targetPath = tracked?.finalSavePath || tracked?.holdingSavePath;
        if (targetPath && fs.existsSync(targetPath)) {
          shell.showItemInFolder(targetPath);
        }
        return undefined;
      }
      case 'showDefaultFolder': {
        const defaultDir = this.host.getDefaultDownloadDir();
        if (defaultDir) {
          await shell.openPath(defaultDir);
        }
        return undefined;
      }
      case 'setShelfEnabled':
      case 'setUiOptions':
        return undefined;
      default:
        throw new Error(`Unsupported downloads.${fn}`);
    }
  }

  private queryDownloads(query: Record<string, any>): TrackedDownload[] {
    let list = Array.from(this.downloads.values()).filter(t => !t.erased);

    if (typeof query.id === 'number') {
      list = list.filter(t => t.data.id === query.id);
    }
    if (typeof query.url === 'string') {
      list = list.filter(t => t.data.url === query.url);
    }
    if (typeof query.finalUrl === 'string') {
      list = list.filter(t => t.data.finalUrl === query.finalUrl);
    }
    if (typeof query.filename === 'string') {
      list = list.filter(t => t.data.filename === query.filename);
    }
    if (typeof query.mime === 'string') {
      list = list.filter(t => t.data.mime === query.mime);
    }
    if (typeof query.state === 'string') {
      list = list.filter(t => t.data.state === query.state);
    }
    if (typeof query.paused === 'boolean') {
      list = list.filter(t => t.data.paused === query.paused);
    }
    if (typeof query.exists === 'boolean') {
      list = list.filter(t => t.data.exists === query.exists);
    }
    if (typeof query.limit === 'number' && query.limit > 0) {
      list = list.slice(0, query.limit);
    }

    return list;
  }
}
