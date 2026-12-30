import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import type {
  BrowserExtensionActionState,
  BrowserExtensionCommand,
  BrowserExtensionContextMenuItem,
  BrowserExtensionStorageSnapshot,
} from '@lynx_common/types/browserExtensions';
import {applicationIpc} from '@lynx_main/ipc/application';
import {contextMenuIpc} from '@lynx_main/ipc/contextMenu';
import classHolder from '@lynx_main/managers/classHolder';
import {
  BrowserWindow,
  type ContextMenuParams,
  type Cookie,
  type DownloadItem,
  ipcMain,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
  type IpcMainServiceWorkerEvent,
  type IpcMainServiceWorkerInvokeEvent,
  Notification,
  type ServiceWorkerMain,
  type Session,
  type WebContents,
} from 'electron';

import ChromeDownloadsBridge, {
  type WillDownloadInterceptOptions,
  type WillDownloadInterceptResult,
} from './downloadsBridge';
import {type ParsedExtensionManifest, resolveSafeExtensionPath} from './manifestUtils';
import NativeMessagingHostManager from './nativeMessaging';

const EXT_INVOKE_CHANNEL = 'lynx-ext:invoke';
const EXT_SUBSCRIBE_CHANNEL = 'lynx-ext:subscribe';
const EXT_UNSUBSCRIBE_CHANNEL = 'lynx-ext:unsubscribe';
const EXT_EVENT_CHANNEL = 'lynx-ext:event';
const EXT_STORAGE_REQ_CHANNEL = 'lynx-ext:storage-req';
const EXT_STORAGE_RES_CHANNEL = 'lynx-ext:storage-res';

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
};

export interface ExtensionBridgeMetadata {
  id: string;
  name: string;
  installPath: string;
  allowFileAccess: boolean;
  iconUrl?: string;
  manifest: ParsedExtensionManifest;
}

export interface TrackedBrowserTab {
  webContentsId: number;
  browserId: string;
  tabId?: string;
  windowType: 'main' | 'quickweb';
  webContents: WebContents;
  window: BrowserWindow;
  lastUrl: string;
  lastTitle: string;
  lastFavIcon: string;
  lastLoading: boolean;
  lastAudible: boolean;
  lastMuted: boolean;
  lastZoom: number;
}

export interface ExtensionBridgeHostCallbacks {
  getExtensionMeta: (extensionId: string) => ExtensionBridgeMetadata | undefined;
  getExtensionsRootDir: () => string;
  getDefaultDownloadDir: () => string;
  openOptionsPage: (extensionId: string) => Promise<boolean>;
  openExtensionPage: (extensionId: string, relativePath: string) => Promise<boolean>;
  openPopupFromApi: (extensionId: string, windowId?: number) => Promise<boolean>;
  onActionStatesChanged: () => void;
  getPermissions: (extensionId: string) => {permissions: string[]; origins: string[]};
  grantPermissions: (extensionId: string, permissions: string[], origins: string[]) => Promise<boolean>;
  revokePermissions: (extensionId: string, permissions: string[], origins: string[]) => Promise<boolean>;
  triggerActionForExtension: (extensionId: string) => Promise<void>;
}

interface ActionOverride {
  title?: string;
  badgeText?: string;
  badgeBackgroundColor?: string;
  badgeTextColor?: string;
  iconUrl?: string;
  popupPath?: string;
  enabled?: boolean;
}

interface StoredActionState {
  global: ActionOverride;
  byTab: Map<number, ActionOverride>;
}

interface ContextMenuEntry {
  id: string;
  parentId?: string;
  type: 'normal' | 'checkbox' | 'radio' | 'separator';
  title: string;
  checked?: boolean;
  contexts: string[];
  enabled: boolean;
  visible: boolean;
  documentUrlPatterns?: string[];
  targetUrlPatterns?: string[];
}

interface SidePanelState {
  defaultPath?: string;
  defaultEnabled: boolean;
  openPanelOnActionClick: boolean;
  byTab: Map<number, {path?: string; enabled?: boolean}>;
}

interface EventSubscriber {
  type: 'frame' | 'service-worker';
  extensionId: string;
  session: Session;
  webContents?: WebContents;
}

interface StoragePendingRequest {
  resolve: (val: BrowserExtensionStorageSnapshot | void) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

interface CallerContext {
  extensionId: string;
  session: Session;
  type: 'frame' | 'service-worker';
  webContents?: WebContents;
  serviceWorker?: ServiceWorkerMain;
}

function parseExtensionIdFromUrl(rawUrl?: string): string | null {
  if (!rawUrl || !rawUrl.startsWith('chrome-extension://')) return null;
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname ? parsed.hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}

function normalizeColor(color: unknown): string {
  if (typeof color === 'string') return color;
  if (Array.isArray(color) && color.length >= 3) {
    const r = Number(color[0]) || 0;
    const g = Number(color[1]) || 0;
    const b = Number(color[2]) || 0;
    const a = color.length >= 4 ? Number(color[3]) : 255;
    if (a >= 255) return `rgb(${r}, ${g}, ${b})`;
    return `rgba(${r}, ${g}, ${b}, ${(Math.max(0, a) / 255).toFixed(3)})`;
  }
  return '';
}

function escapeRegex(str: string): string {
  return str.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
}

function matchesGlob(pattern: string, value: string): boolean {
  const regexStr = `^${pattern.split('*').map(escapeRegex).join('.*').replace(/\\\?/g, '.')}$`;
  try {
    return new RegExp(regexStr, 'i').test(value);
  } catch {
    return false;
  }
}

/**
 * Matches a URL against a Chrome extension match pattern (e.g. "https://*.example.com/*", "<all_urls>").
 */
export function matchesChromeUrlPattern(pattern: string, rawUrl: string): boolean {
  if (!pattern || !rawUrl) return false;
  if (pattern === '<all_urls>') {
    return /^(?:https?|file|ftp|ws|wss):\/\//i.test(rawUrl);
  }

  const patternMatch = /^(\*|https?|file|ftp|chrome-extension):\/\/([^/]*)(\/.*)$/.exec(pattern);
  if (!patternMatch) {
    return matchesGlob(pattern, rawUrl);
  }

  const [, schemePattern, hostPattern, pathPattern] = patternMatch;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  const urlScheme = parsed.protocol.replace(/:$/, '').toLowerCase();
  if (schemePattern === '*') {
    if (urlScheme !== 'http' && urlScheme !== 'https') return false;
  } else if (urlScheme !== schemePattern.toLowerCase()) {
    return false;
  }

  if (schemePattern !== 'file') {
    const urlHost = parsed.hostname.toLowerCase();
    const targetHost = hostPattern.toLowerCase();
    if (targetHost !== '*') {
      if (targetHost.startsWith('*.')) {
        const suffix = targetHost.slice(2);
        if (urlHost !== suffix && !urlHost.endsWith(`.${suffix}`)) return false;
      } else if (urlHost !== targetHost) {
        return false;
      }
    }
  }

  const fullPath = `${parsed.pathname}${parsed.search}`;
  const pathRegex = new RegExp(`^${pathPattern.split('*').map(escapeRegex).join('.*')}$`);
  return pathRegex.test(fullPath);
}

function getContextTypesFromParams(params: ContextMenuParams): Set<string> {
  const contexts = new Set<string>(['all']);
  if (params.mediaType === 'image' || params.mediaType === 'video' || params.mediaType === 'audio') {
    contexts.add(params.mediaType);
  }
  if (params.linkURL) contexts.add('link');
  if (params.frameURL) contexts.add('frame');
  if (params.selectionText) contexts.add('selection');
  if (params.isEditable) contexts.add('editable');
  if (params.pageURL) contexts.add('page');
  return contexts;
}

function formatContextMenuTitle(title: string, params: ContextMenuParams): string {
  if (!params.selectionText || !title.includes('%s')) return title;
  const trimmed = params.selectionText.length > 64 ? `${params.selectionText.slice(0, 61)}...` : params.selectionText;
  return title.split('%s').join(trimmed);
}

function pickBestValueFromMap<T>(map: Record<string, T>, preferredSize = 32): T | undefined {
  const entries = Object.entries(map)
    .map(([k, v]) => ({size: Number.parseInt(k, 10) || 0, value: v}))
    .filter(e => e.value !== undefined)
    .sort((a, b) => a.size - b.size);
  if (entries.length === 0) return undefined;
  return (entries.find(e => e.size >= preferredSize) ?? entries[entries.length - 1]).value;
}

async function readIconPathToDataUrl(extensionDir: string, relativePath: string): Promise<string | undefined> {
  const absPath = resolveSafeExtensionPath(extensionDir, relativePath);
  if (!absPath) return undefined;
  try {
    const bytes = await fs.promises.readFile(absPath);
    const ext = path.extname(absPath).toLowerCase();
    const mime = MIME_BY_EXT[ext] ?? 'image/png';
    return `data:${mime};base64,${bytes.toString('base64')}`;
  } catch {
    return undefined;
  }
}

function mapElectronCookieToChrome(cookie: Cookie): Record<string, any> {
  return {
    name: cookie.name,
    value: cookie.value,
    domain: cookie.domain ?? '',
    hostOnly: Boolean(cookie.hostOnly),
    path: cookie.path ?? '/',
    secure: Boolean(cookie.secure),
    httpOnly: Boolean(cookie.httpOnly),
    sameSite: cookie.sameSite ?? 'unspecified',
    session: Boolean(cookie.session),
    expirationDate: cookie.expirationDate,
    storeId: '0',
  };
}

function mapCookieCause(cause: string): string {
  if (cause === 'expired-overwrite') return 'expired_overwrite';
  if (cause === 'overwrite' || cause === 'expired' || cause === 'evicted') return cause;
  return 'explicit';
}

/**
 * Main-process Chrome Extension API bridge for Electron 45.
 * Routes IPC from both chrome-extension:// frames (ipcMain) and MV3 service workers (ServiceWorkerMain.ipc),
 * maintains tab/window/action/contextMenu/sidePanel state, and dispatches extension events (waking stopped SWs).
 */
export default class ChromeExtensionApiBridge {
  private readonly callbacks: ExtensionBridgeHostCallbacks;
  private readonly nativeMessaging = new NativeMessagingHostManager();
  private readonly downloadsBridge: ChromeDownloadsBridge;
  private readonly attachedSessions = new Set<Session>();
  private readonly attachedWorkers = new WeakSet<ServiceWorkerMain>();
  private readonly observedWindows = new WeakSet<BrowserWindow>();
  private readonly tabsByWebContentsId = new Map<number, TrackedBrowserTab>();
  private readonly browserIdToWebContentsId = new Map<string, number>();
  private readonly browserIdToTabId = new Map<string, string>();
  private readonly activeWebContentsByWindow = new Map<number, number>();
  private readonly actionStateByExt = new Map<string, StoredActionState>();
  private readonly contextMenusByExt = new Map<string, Map<string, ContextMenuEntry>>();
  private readonly persistedContextMenus = new Map<string, ContextMenuEntry[]>();
  private readonly initializedMenuExtensions = new Map<string, string>();
  private readonly sidePanelByExt = new Map<string, SidePanelState>();
  private readonly notificationsByExt = new Map<string, Map<string, {notification: Notification; options: any}>>();
  private readonly subscribersByEvent = new Map<string, EventSubscriber[]>();
  private readonly observedSubscriberWebContents = new WeakSet<WebContents>();
  private readonly insertedCssKeys = new Map<string, string[]>();
  private readonly pendingStorageRequests = new Map<string, StoragePendingRequest>();
  private readonly tabCreatedWaiters: Array<(tab: TrackedBrowserTab) => void> = [];
  private readonly privacyValues = new Map<string, unknown>();
  private readonly frameNativePorts = new WeakMap<WebContents, Set<string>>();

  private contextMenuSaveTimer: NodeJS.Timeout | undefined;
  private activeBrowserId: string | null = null;
  private lastFocusedWindowId: number | null = null;
  private ipcRegistered = false;

  constructor(callbacks: ExtensionBridgeHostCallbacks) {
    this.callbacks = callbacks;
    this.downloadsBridge = new ChromeDownloadsBridge({
      hasDownloadListenersOrPermission: ses => this.hasDownloadListenersOrPermission(ses),
      wakeDownloadExtensions: ses => this.wakeDownloadExtensions(ses),
      getDeterminingFilenameSubscribers: ses => this.getDeterminingFilenameSubscribers(ses),
      emitDownloadEvent: (eventName, ...args) => this.emitEvent(null, eventName, ...args),
      getExtensionName: extId => this.callbacks.getExtensionMeta(extId)?.name,
      getDefaultDownloadDir: () => this.callbacks.getDefaultDownloadDir(),
    });
  }

  public initGlobalIpc(): void {
    if (this.ipcRegistered) return;
    this.ipcRegistered = true;

    ipcMain.removeHandler(EXT_INVOKE_CHANNEL);
    ipcMain.handle(EXT_INVOKE_CHANNEL, (event: IpcMainInvokeEvent, method: string, ...args: any[]) => {
      const url = event.senderFrame?.url || event.sender.getURL();
      const extensionId = parseExtensionIdFromUrl(url);
      if (!extensionId) {
        throw new Error(`Rejected extension API call "${method}" from non-extension origin`);
      }
      return this.handleInvoke(
        {
          extensionId,
          session: event.sender.session,
          type: 'frame',
          webContents: event.sender,
        },
        method,
        args,
      );
    });

    ipcMain.on(EXT_SUBSCRIBE_CHANNEL, (event: IpcMainEvent, eventName: string) => {
      const url = event.senderFrame?.url || event.sender.getURL();
      const extensionId = parseExtensionIdFromUrl(url);
      if (!extensionId || typeof eventName !== 'string') return;
      this.addSubscriber(
        {
          type: 'frame',
          extensionId,
          session: event.sender.session,
          webContents: event.sender,
        },
        eventName,
      );
    });

    ipcMain.on(EXT_UNSUBSCRIBE_CHANNEL, (event: IpcMainEvent, eventName: string) => {
      const url = event.senderFrame?.url || event.sender.getURL();
      const extensionId = parseExtensionIdFromUrl(url);
      if (!extensionId || typeof eventName !== 'string') return;
      this.removeSubscriber(extensionId, eventName, 'frame', event.sender);
    });

    ipcMain.on(EXT_STORAGE_RES_CHANNEL, (_event: IpcMainEvent, res: any) => {
      this.resolveStorageResponse(res);
    });
  }

  public attachSession(ses: Session): void {
    if (this.attachedSessions.has(ses)) return;
    this.attachedSessions.add(ses);

    // Attach to any already-running extension service workers
    const running = ses.serviceWorkers.getAllRunning();
    for (const versionIdStr of Object.keys(running)) {
      const versionId = Number(versionIdStr);
      const worker = ses.serviceWorkers.getWorkerFromVersionID(versionId);
      if (worker) {
        this.attachServiceWorker(ses, worker);
      }
    }

    // Attach to future MV3 service workers as soon as they start
    ses.serviceWorkers.on('running-status-changed', details => {
      if (details.runningStatus !== 'starting' && details.runningStatus !== 'running') return;
      const worker = ses.serviceWorkers.getWorkerFromVersionID(details.versionId);
      if (worker) {
        this.attachServiceWorker(ses, worker);
      }
    });

    // Bridge Chromium session cookie changes to chrome.cookies.onChanged
    ses.cookies.on('changed', (_event, cookie, cause, removed) => {
      this.emitEvent(null, 'cookies.onChanged', {
        removed,
        cookie: mapElectronCookieToChrome(cookie),
        cause: mapCookieCause(cause),
      });
    });
  }

  private attachServiceWorker(ses: Session, worker: ServiceWorkerMain): void {
    if (this.attachedWorkers.has(worker)) return;
    const extensionId = parseExtensionIdFromUrl(worker.scope);
    if (!extensionId) return;

    this.attachedWorkers.add(worker);

    worker.ipc.handle(EXT_INVOKE_CHANNEL, (_event: IpcMainServiceWorkerInvokeEvent, method: string, ...args: any[]) =>
      this.handleInvoke(
        {
          extensionId,
          session: ses,
          type: 'service-worker',
          serviceWorker: worker,
        },
        method,
        args,
      ),
    );

    worker.ipc.on(EXT_SUBSCRIBE_CHANNEL, (_event: IpcMainServiceWorkerEvent, eventName: string) => {
      if (typeof eventName !== 'string') return;
      this.addSubscriber({type: 'service-worker', extensionId, session: ses}, eventName);
    });

    worker.ipc.on(EXT_UNSUBSCRIBE_CHANNEL, (_event: IpcMainServiceWorkerEvent, eventName: string) => {
      if (typeof eventName !== 'string') return;
      this.removeSubscriber(extensionId, eventName, 'service-worker');
    });

    worker.ipc.on(EXT_STORAGE_RES_CHANNEL, (_event: IpcMainServiceWorkerEvent, res: any) => {
      this.resolveStorageResponse(res);
    });
  }

  private addSubscriber(sub: EventSubscriber, eventName: string): void {
    let list = this.subscribersByEvent.get(eventName);
    if (!list) {
      list = [];
      this.subscribersByEvent.set(eventName, list);
    }

    const exists = list.some(
      existing =>
        existing.type === sub.type &&
        existing.extensionId === sub.extensionId &&
        existing.session === sub.session &&
        existing.webContents === sub.webContents,
    );
    if (exists) return;

    list.push(sub);

    if (sub.type === 'frame' && sub.webContents) {
      const wc = sub.webContents;
      if (!this.observedSubscriberWebContents.has(wc)) {
        this.observedSubscriberWebContents.add(wc);
        wc.once('destroyed', () => {
          this.removeAllSubscribersForWebContents(wc);
        });
      }
    }
  }

  private removeSubscriber(
    extensionId: string,
    eventName: string,
    type: 'frame' | 'service-worker',
    webContents?: WebContents,
  ): void {
    const list = this.subscribersByEvent.get(eventName);
    if (!list) return;
    const filtered = list.filter(
      s => !(s.extensionId === extensionId && s.type === type && (type !== 'frame' || s.webContents === webContents)),
    );
    if (filtered.length === 0) {
      this.subscribersByEvent.delete(eventName);
    } else {
      this.subscribersByEvent.set(eventName, filtered);
    }
  }

  private removeAllSubscribersForWebContents(wc: WebContents): void {
    for (const [eventName, list] of this.subscribersByEvent.entries()) {
      const filtered = list.filter(s => s.webContents !== wc);
      if (filtered.length === 0) {
        this.subscribersByEvent.delete(eventName);
      } else {
        this.subscribersByEvent.set(eventName, filtered);
      }
    }
  }

  public clearExtensionState(extensionId: string, options?: {clearPersistedMenus?: boolean}): void {
    this.actionStateByExt.delete(extensionId);
    this.sidePanelByExt.delete(extensionId);
    this.nativeMessaging.disconnectAllForExtension(extensionId);

    if (options?.clearPersistedMenus) {
      this.contextMenusByExt.delete(extensionId);
      const removedMenus = this.persistedContextMenus.delete(extensionId);
      const removedInit = this.initializedMenuExtensions.delete(extensionId);
      if (removedMenus || removedInit) {
        this.schedulePersistContextMenus();
      }
    }

    const notifs = this.notificationsByExt.get(extensionId);
    if (notifs) {
      for (const entry of notifs.values()) {
        try {
          entry.notification.close();
        } catch {
          // Ignored
        }
      }
      this.notificationsByExt.delete(extensionId);
    }

    for (const [eventName, list] of this.subscribersByEvent.entries()) {
      const filtered = list.filter(s => s.extensionId !== extensionId);
      if (filtered.length === 0) {
        this.subscribersByEvent.delete(eventName);
      } else {
        this.subscribersByEvent.set(eventName, filtered);
      }
    }
  }

  public disconnectNativePorts(extensionId: string): void {
    this.nativeMessaging.disconnectAllForExtension(extensionId);
  }

  public dispose(): void {
    if (this.contextMenuSaveTimer) {
      clearTimeout(this.contextMenuSaveTimer);
      this.contextMenuSaveTimer = undefined;
      this.flushPersistedContextMenusSync();
    }
    this.nativeMessaging.dispose();
  }

  private getContextMenusStorePath(): string {
    return path.join(this.callbacks.getExtensionsRootDir(), '_context_menus.json');
  }

  private buildPersistedMenusPayload(): {
    menus: Record<string, ContextMenuEntry[]>;
    initialized: Record<string, string>;
  } {
    const menus: Record<string, ContextMenuEntry[]> = {};
    for (const [extId, entries] of this.persistedContextMenus.entries()) {
      if (entries.length > 0) {
        menus[extId] = entries;
      }
    }
    const initialized: Record<string, string> = {};
    for (const [extId, version] of this.initializedMenuExtensions.entries()) {
      initialized[extId] = version;
    }
    return {menus, initialized};
  }

  /**
   * Loads persisted extension context menus so MV3 extensions that register menus only inside
   * `chrome.runtime.onInstalled` retain their right-click menu items across app restarts.
   */
  public async loadPersistedContextMenus(): Promise<void> {
    const filePath = this.getContextMenusStorePath();
    try {
      const raw = await fs.promises.readFile(filePath, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, any>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;

      this.persistedContextMenus.clear();
      this.initializedMenuExtensions.clear();

      const hasEnvelope = parsed.menus && typeof parsed.menus === 'object' && !Array.isArray(parsed.menus);
      const rawMenus: Record<string, unknown> = hasEnvelope ? parsed.menus : parsed;

      for (const [extId, entries] of Object.entries(rawMenus)) {
        if (!Array.isArray(entries)) continue;
        const valid = entries.filter((e): e is ContextMenuEntry =>
          Boolean(e && typeof e === 'object' && typeof e.id === 'string' && Array.isArray(e.contexts)),
        );
        if (valid.length > 0) {
          this.persistedContextMenus.set(extId, valid);
        }
      }

      if (hasEnvelope && parsed.initialized && typeof parsed.initialized === 'object') {
        for (const [extId, ver] of Object.entries(parsed.initialized)) {
          if (typeof ver === 'string') {
            this.initializedMenuExtensions.set(extId, ver);
          }
        }
      }
    } catch {
      // Missing or invalid cache file is safe to ignore on first boot
    }
  }

  public restoreContextMenusForExtension(extensionId: string): void {
    const existing = this.contextMenusByExt.get(extensionId);
    if (existing && existing.size > 0) return;

    const saved = this.persistedContextMenus.get(extensionId);
    if (!saved || saved.length === 0) return;

    const restored = new Map<string, ContextMenuEntry>();
    for (const entry of saved) {
      restored.set(entry.id, {...entry, contexts: [...entry.contexts]});
    }
    this.contextMenusByExt.set(extensionId, restored);
  }

  /**
   * Ensures extensions declaring `contextMenus` that register items only in `runtime.onInstalled`
   * (e.g. MV3 extensions whose previous SW boot crashed before Chromium fired `onInstalled`, or
   * subsequent `loadExtension()` boots) get a one-time bridged `onInstalled` recovery dispatch.
   */
  public async ensureContextMenusInitialized(
    ses: Session,
    extensionId: string,
    manifest: ParsedExtensionManifest,
  ): Promise<void> {
    if (!manifest.permissions.includes('contextMenus')) return;

    const existingMenus = this.contextMenusByExt.get(extensionId);
    if (existingMenus && existingMenus.size > 0) {
      if (this.initializedMenuExtensions.get(extensionId) !== manifest.version) {
        this.initializedMenuExtensions.set(extensionId, manifest.version);
        this.schedulePersistContextMenus();
      }
      return;
    }

    if (this.initializedMenuExtensions.get(extensionId) === manifest.version) {
      return;
    }

    if (manifest.hasServiceWorker) {
      await this.ensureServiceWorker(ses, extensionId);
    }

    // Wait up to 2s for either native startup to create menus or `runtime.onInstalled` to subscribe
    const deadline = Date.now() + 2000;
    while (Date.now() < deadline) {
      if (!ses.extensions.getExtension(extensionId)) return;
      if ((this.contextMenusByExt.get(extensionId)?.size ?? 0) > 0) {
        this.initializedMenuExtensions.set(extensionId, manifest.version);
        this.schedulePersistContextMenus();
        return;
      }
      const hasListener = (this.subscribersByEvent.get('runtime.onInstalled') ?? []).some(
        s => s.extensionId === extensionId && s.session === ses,
      );
      if (hasListener) break;
      await new Promise(resolve => setTimeout(resolve, 50));
    }

    // Brief settle window so native Chromium onInstalled (if firing) runs first
    await new Promise(resolve => setTimeout(resolve, 120));
    if (!ses.extensions.getExtension(extensionId)) return;

    if ((this.contextMenusByExt.get(extensionId)?.size ?? 0) > 0) {
      this.initializedMenuExtensions.set(extensionId, manifest.version);
      await this.flushPersistedContextMenus();
      return;
    }

    const hasListener = (this.subscribersByEvent.get('runtime.onInstalled') ?? []).some(
      s => s.extensionId === extensionId && s.session === ses,
    );
    if (!hasListener) return;

    // Dispatch with reason='update' to trigger menu/rule setup without opening first-install onboarding tabs
    this.emitEvent(extensionId, 'runtime.onInstalled', {
      reason: 'update',
      previousVersion: manifest.version,
    });

    const menuDeadline = Date.now() + 800;
    while (Date.now() < menuDeadline) {
      if ((this.contextMenusByExt.get(extensionId)?.size ?? 0) > 0) break;
      await new Promise(resolve => setTimeout(resolve, 50));
    }

    this.initializedMenuExtensions.set(extensionId, manifest.version);
    await this.flushPersistedContextMenus();
  }

  private syncPersistedMenusForExtension(extensionId: string): void {
    const entries = this.contextMenusByExt.get(extensionId);
    if (!entries || entries.size === 0) {
      this.persistedContextMenus.delete(extensionId);
    } else {
      this.persistedContextMenus.set(
        extensionId,
        Array.from(entries.values()).map(e => ({...e, contexts: [...e.contexts]})),
      );
      const version = this.callbacks.getExtensionMeta(extensionId)?.manifest.version;
      if (version) {
        this.initializedMenuExtensions.set(extensionId, version);
      }
    }
    this.schedulePersistContextMenus();
  }

  private schedulePersistContextMenus(): void {
    if (this.contextMenuSaveTimer) clearTimeout(this.contextMenuSaveTimer);
    this.contextMenuSaveTimer = setTimeout(() => {
      this.contextMenuSaveTimer = undefined;
      void this.flushPersistedContextMenus();
    }, 100);
  }

  private flushPersistedContextMenusSync(): void {
    const storePath = this.getContextMenusStorePath();
    const tmpPath = `${storePath}.${randomUUID()}.tmp`;
    const payload = this.buildPersistedMenusPayload();
    try {
      fs.mkdirSync(path.dirname(storePath), {recursive: true});
      fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
      fs.renameSync(tmpPath, storePath);
    } catch {
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        // Ignored
      }
    }
  }

  private async flushPersistedContextMenus(): Promise<void> {
    const storePath = this.getContextMenusStorePath();
    const tmpPath = `${storePath}.${randomUUID()}.tmp`;
    const payload = this.buildPersistedMenusPayload();
    try {
      await fs.promises.mkdir(path.dirname(storePath), {recursive: true});
      await fs.promises.writeFile(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
      await fs.promises.rename(tmpPath, storePath);
    } catch {
      await fs.promises.unlink(tmpPath).catch(() => {});
    }
  }

  // ==================== Downloads & Navigation Target Hooks ====================

  public handleWillDownload(
    item: DownloadItem,
    webContents: WebContents,
    options: WillDownloadInterceptOptions,
  ): WillDownloadInterceptResult {
    return this.downloadsBridge.interceptWillDownload(item, webContents, options);
  }

  public setDownloadFinalSavePath(downloadId: number, finalPath: string): void {
    this.downloadsBridge.setFinalSavePath(downloadId, finalPath);
  }

  public notifyCreatedNavigationTarget(details: {
    sourceTabId: number;
    sourceProcessId: number;
    sourceFrameId: number;
    url: string;
    tabId: number;
    timeStamp: number;
  }): void {
    this.emitEvent(null, 'webNavigation.onCreatedNavigationTarget', details);
  }

  private hasDownloadListenersOrPermission(ses: Session): boolean {
    const detSubs = this.subscribersByEvent.get('downloads.onDeterminingFilename');
    if (detSubs?.some(s => s.session === ses)) return true;

    const createdSubs = this.subscribersByEvent.get('downloads.onCreated');
    if (createdSubs?.some(s => s.session === ses)) return true;

    for (const ext of ses.extensions.getAllExtensions()) {
      const meta = this.callbacks.getExtensionMeta(ext.id);
      if (meta?.manifest.permissions.includes('downloads')) {
        return true;
      }
    }
    return false;
  }

  private async wakeDownloadExtensions(ses: Session): Promise<void> {
    const tasks: Promise<unknown>[] = [];
    for (const ext of ses.extensions.getAllExtensions()) {
      const meta = this.callbacks.getExtensionMeta(ext.id);
      if (meta?.manifest.permissions.includes('downloads') && meta.manifest.hasServiceWorker) {
        tasks.push(this.ensureServiceWorker(ses, ext.id));
      }
    }
    if (tasks.length > 0) {
      await Promise.allSettled(tasks);
    }
  }

  private getDeterminingFilenameSubscribers(ses: Session): Array<{
    key: string;
    extensionId: string;
    dispatch: (downloadItem: any, token: string) => void;
  }> {
    const subs = (this.subscribersByEvent.get('downloads.onDeterminingFilename') ?? []).filter(s => s.session === ses);
    return subs.map((sub, idx) => ({
      key: `${sub.extensionId}:${sub.type}:${idx}`,
      extensionId: sub.extensionId,
      dispatch: (downloadItem, token) => {
        if (sub.type === 'frame') {
          if (sub.webContents && !sub.webContents.isDestroyed()) {
            sub.webContents.send(EXT_EVENT_CHANNEL, 'downloads.onDeterminingFilename', downloadItem, token);
          }
        } else {
          void this.sendEventToServiceWorker(sub.session, sub.extensionId, 'downloads.onDeterminingFilename', [
            downloadItem,
            token,
          ]);
        }
      },
    }));
  }

  private findRunningWorker(ses: Session, extensionId: string): ServiceWorkerMain | undefined {
    const scopePrefix = `chrome-extension://${extensionId}/`;
    const running = ses.serviceWorkers.getAllRunning();
    for (const [versionIdStr, info] of Object.entries(running)) {
      if (info.scope === scopePrefix || info.scope.startsWith(scopePrefix)) {
        const worker = ses.serviceWorkers.getWorkerFromVersionID(Number(versionIdStr));
        if (worker && !worker.isDestroyed()) {
          return worker;
        }
      }
    }
    return undefined;
  }

  private async ensureServiceWorker(ses: Session, extensionId: string): Promise<ServiceWorkerMain | undefined> {
    const existing = this.findRunningWorker(ses, extensionId);
    if (existing) {
      this.attachServiceWorker(ses, existing);
      return existing;
    }

    const scope = `chrome-extension://${extensionId}/`;
    try {
      const worker = await ses.serviceWorkers.startWorkerForScope(scope);
      if (worker && !worker.isDestroyed()) {
        this.attachServiceWorker(ses, worker);
        return worker;
      }
    } catch {
      // If worker was mid-startup, check running workers again briefly
      await new Promise(resolve => setTimeout(resolve, 60));
      const retry = this.findRunningWorker(ses, extensionId);
      if (retry) {
        this.attachServiceWorker(ses, retry);
        return retry;
      }
    }

    return undefined;
  }

  /**
   * Emits a Chrome extension event to matching subscribed frames and MV3 service workers.
   * For targeted user-initiated events (action/contextMenu/command), also wakes MV3 SW if needed.
   */
  public emitEvent(targetExtensionId: string | null, eventName: string, ...args: any[]): void {
    const subscribers = this.subscribersByEvent.get(eventName) ?? [];
    const matched = targetExtensionId ? subscribers.filter(s => s.extensionId === targetExtensionId) : subscribers;

    let dispatchedToSw = false;

    for (const sub of matched) {
      if (sub.type === 'frame') {
        if (sub.webContents && !sub.webContents.isDestroyed()) {
          sub.webContents.send(EXT_EVENT_CHANNEL, eventName, ...args);
        }
      } else {
        dispatchedToSw = true;
        void this.sendEventToServiceWorker(sub.session, sub.extensionId, eventName, args);
      }
    }

    // Wake stopped MV3 SW for targeted user actions even if its idle termination dropped prior listeners
    if (targetExtensionId && !dispatchedToSw) {
      const meta = this.callbacks.getExtensionMeta(targetExtensionId);
      if (meta?.manifest.hasServiceWorker) {
        for (const ses of this.attachedSessions) {
          if (ses.extensions.getExtension(targetExtensionId)) {
            void this.sendEventToServiceWorker(ses, targetExtensionId, eventName, args);
          }
        }
      }
    }
  }

  private async sendEventToServiceWorker(
    ses: Session,
    extensionId: string,
    eventName: string,
    args: any[],
  ): Promise<void> {
    const worker = await this.ensureServiceWorker(ses, extensionId);
    if (worker && !worker.isDestroyed()) {
      try {
        worker.send(EXT_EVENT_CHANNEL, eventName, ...args);
      } catch {
        // Ignore send errors on workers tearing down
      }
    }
  }

  // ==================== Tab & Window Tracking ====================

  private observeWindow(win: BrowserWindow): void {
    if (this.observedWindows.has(win) || win.isDestroyed()) return;
    this.observedWindows.add(win);

    const winId = win.id;
    if (win.isFocused()) {
      this.lastFocusedWindowId = winId;
    }

    win.on('focus', () => {
      this.lastFocusedWindowId = winId;
      this.emitEvent(null, 'windows.onFocusChanged', winId);
    });

    win.on('blur', () => {
      const focused = BrowserWindow.getFocusedWindow();
      if (!focused) {
        this.emitEvent(null, 'windows.onFocusChanged', -1);
      }
    });

    win.on('closed', () => {
      this.activeWebContentsByWindow.delete(winId);
      if (this.lastFocusedWindowId === winId) {
        this.lastFocusedWindowId = null;
      }
      this.emitEvent(null, 'windows.onRemoved', winId);
    });
  }

  public registerTab(info: {
    browserId: string;
    tabId?: string;
    windowType: 'main' | 'quickweb';
    webContents: WebContents;
    window: BrowserWindow;
  }): void {
    const {browserId, tabId, windowType, webContents, window: win} = info;
    if (webContents.isDestroyed()) return;

    const wcId = webContents.id;
    if (this.tabsByWebContentsId.has(wcId)) return;

    this.observeWindow(win);

    const tracked: TrackedBrowserTab = {
      webContentsId: wcId,
      browserId,
      tabId: tabId ?? this.browserIdToTabId.get(browserId),
      windowType,
      webContents,
      window: win,
      lastUrl: webContents.getURL() || '',
      lastTitle: webContents.getTitle() || '',
      lastFavIcon: '',
      lastLoading: webContents.isLoading(),
      lastAudible: webContents.isCurrentlyAudible(),
      lastMuted: webContents.audioMuted,
      lastZoom: webContents.getZoomFactor(),
    };

    this.tabsByWebContentsId.set(wcId, tracked);
    this.browserIdToWebContentsId.set(browserId, wcId);

    if (!this.activeWebContentsByWindow.has(win.id) || this.activeBrowserId === browserId) {
      this.activeWebContentsByWindow.set(win.id, wcId);
    }

    this.attachTabWebContentsListeners(tracked);

    const tabObj = this.buildTabObject(tracked);
    this.emitEvent(null, 'tabs.onCreated', tabObj);

    while (this.tabCreatedWaiters.length > 0) {
      const waiter = this.tabCreatedWaiters.shift();
      waiter?.(tracked);
    }
  }

  public unregisterTab(webContentsId: number): void {
    const tracked = this.tabsByWebContentsId.get(webContentsId);
    if (!tracked) return;

    this.tabsByWebContentsId.delete(webContentsId);
    if (this.browserIdToWebContentsId.get(tracked.browserId) === webContentsId) {
      this.browserIdToWebContentsId.delete(tracked.browserId);
      this.browserIdToTabId.delete(tracked.browserId);
    }

    const winId = tracked.window.isDestroyed() ? -1 : tracked.window.id;
    if (this.activeWebContentsByWindow.get(winId) === webContentsId) {
      this.activeWebContentsByWindow.delete(winId);
    }

    for (const actionState of this.actionStateByExt.values()) {
      actionState.byTab.delete(webContentsId);
    }
    for (const sp of this.sidePanelByExt.values()) {
      sp.byTab.delete(webContentsId);
    }

    this.emitEvent(null, 'tabs.onRemoved', webContentsId, {
      windowId: winId,
      isWindowClosing: tracked.window.isDestroyed(),
    });
    this.callbacks.onActionStatesChanged();
  }

  public setActiveBrowser(browserId: string | null, tabId: string | null, win?: BrowserWindow): void {
    this.activeBrowserId = browserId;
    if (browserId && tabId) {
      this.browserIdToTabId.set(browserId, tabId);
    }

    if (!browserId) {
      this.callbacks.onActionStatesChanged();
      return;
    }

    const wcId = this.browserIdToWebContentsId.get(browserId);
    if (wcId === undefined) {
      this.callbacks.onActionStatesChanged();
      return;
    }

    const tracked = this.tabsByWebContentsId.get(wcId);
    if (!tracked) return;

    if (tabId) {
      tracked.tabId = tabId;
    }
    if (win && !win.isDestroyed()) {
      tracked.window = win;
      this.observeWindow(win);
    }

    const winId = tracked.window.isDestroyed() ? -1 : tracked.window.id;
    const prevActive = this.activeWebContentsByWindow.get(winId);
    this.activeWebContentsByWindow.set(winId, wcId);

    if (prevActive !== wcId) {
      this.emitEvent(null, 'tabs.onActivated', {tabId: wcId, windowId: winId});
      this.callbacks.onActionStatesChanged();
    }
  }

  public getActiveWebContentsId(browserId?: string, windowType?: 'main' | 'quickweb'): number | undefined {
    if (browserId) {
      const id = this.browserIdToWebContentsId.get(browserId);
      if (id !== undefined) return id;
    }

    if (windowType === 'quickweb') {
      const qwWin = classHolder.quickWindowManager?.getWindow();
      if (qwWin && !qwWin.isDestroyed()) {
        const active = this.activeWebContentsByWindow.get(qwWin.id);
        if (active !== undefined) return active;
      }
    }

    if (windowType === 'main') {
      const mainWin = classHolder.appManager?.getMainWindow();
      if (mainWin && !mainWin.isDestroyed()) {
        const active = this.activeWebContentsByWindow.get(mainWin.id);
        if (active !== undefined) return active;
      }
    }

    if (this.activeBrowserId) {
      const active = this.browserIdToWebContentsId.get(this.activeBrowserId);
      if (active !== undefined) return active;
    }

    if (this.lastFocusedWindowId !== null) {
      const active = this.activeWebContentsByWindow.get(this.lastFocusedWindowId);
      if (active !== undefined) return active;
    }

    const first = this.tabsByWebContentsId.keys().next();
    return first.done ? undefined : first.value;
  }

  public getActiveTabObject(windowType?: 'main' | 'quickweb'): Record<string, any> | undefined {
    const wcId = this.getActiveWebContentsId(undefined, windowType);
    if (wcId === undefined) return undefined;
    const tracked = this.tabsByWebContentsId.get(wcId);
    return tracked ? this.buildTabObject(tracked) : undefined;
  }

  private attachTabWebContentsListeners(tracked: TrackedBrowserTab): void {
    const wc = tracked.webContents;
    const tabId = tracked.webContentsId;

    const emitTabUpdated = (changeInfo: Record<string, any>) => {
      if (wc.isDestroyed() || !this.tabsByWebContentsId.has(tabId)) return;
      this.emitEvent(null, 'tabs.onUpdated', tabId, changeInfo, this.buildTabObject(tracked));
    };

    wc.on('did-start-navigation', event => {
      const frameId = event.isMainFrame ? 0 : (event.frame?.routingId ?? 1);
      const parentFrameId = event.isMainFrame ? -1 : 0;
      const timeStamp = Date.now();
      this.emitEvent(null, 'webNavigation.onBeforeNavigate', {
        tabId,
        url: event.url,
        frameId,
        parentFrameId,
        processId: -1,
        timeStamp,
      });

      if (event.isMainFrame && event.url !== tracked.lastUrl) {
        tracked.lastUrl = event.url;
        emitTabUpdated({url: event.url, status: 'loading'});
      }
    });

    wc.on('did-navigate', (_event, url) => {
      const timeStamp = Date.now();
      tracked.lastUrl = url;
      this.emitEvent(null, 'webNavigation.onCommitted', {
        tabId,
        url,
        frameId: 0,
        transitionType: 'link',
        transitionQualifiers: [],
        processId: wc.getProcessId(),
        timeStamp,
      });
      emitTabUpdated({url});
    });

    wc.on('did-navigate-in-page', (_event, url, isMainFrame) => {
      const timeStamp = Date.now();
      const frameId = isMainFrame ? 0 : 1;
      this.emitEvent(null, 'webNavigation.onHistoryStateUpdated', {
        tabId,
        url,
        frameId,
        transitionType: 'link',
        transitionQualifiers: [],
        processId: wc.getProcessId(),
        timeStamp,
      });
      if (isMainFrame && url !== tracked.lastUrl) {
        tracked.lastUrl = url;
        emitTabUpdated({url});
      }
    });

    wc.on('dom-ready', () => {
      this.emitEvent(null, 'webNavigation.onDOMContentLoaded', {
        tabId,
        url: wc.getURL(),
        frameId: 0,
        processId: wc.getProcessId(),
        timeStamp: Date.now(),
      });
    });

    wc.on('did-finish-load', () => {
      this.emitEvent(null, 'webNavigation.onCompleted', {
        tabId,
        url: wc.getURL(),
        frameId: 0,
        processId: wc.getProcessId(),
        timeStamp: Date.now(),
      });
    });

    wc.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      this.emitEvent(null, 'webNavigation.onErrorOccurred', {
        tabId,
        url: validatedURL,
        frameId: isMainFrame ? 0 : 1,
        error: `${errorDescription} (${errorCode})`,
        processId: wc.getProcessId(),
        timeStamp: Date.now(),
      });
    });

    wc.on('did-start-loading', () => {
      if (!tracked.lastLoading) {
        tracked.lastLoading = true;
        emitTabUpdated({status: 'loading'});
      }
    });

    wc.on('did-stop-loading', () => {
      if (tracked.lastLoading) {
        tracked.lastLoading = false;
        emitTabUpdated({status: 'complete'});
      }
    });

    wc.on('page-title-updated', (_event, title) => {
      if (title !== tracked.lastTitle) {
        tracked.lastTitle = title;
        emitTabUpdated({title});
      }
    });

    wc.on('page-favicon-updated', (_event, favicons) => {
      const favIconUrl = favicons[0] || '';
      if (favIconUrl && favIconUrl !== tracked.lastFavIcon) {
        tracked.lastFavIcon = favIconUrl;
        emitTabUpdated({favIconUrl});
      }
    });

    wc.on('media-started-playing', () => {
      tracked.lastAudible = true;
      emitTabUpdated({audible: true});
    });

    wc.on('media-paused', () => {
      tracked.lastAudible = false;
      emitTabUpdated({audible: false});
    });

    wc.on('zoom-changed', () => {
      if (wc.isDestroyed()) return;
      const newZoomFactor = wc.getZoomFactor();
      const oldZoomFactor = tracked.lastZoom;
      tracked.lastZoom = newZoomFactor;
      this.emitEvent(null, 'tabs.onZoomChange', {
        tabId,
        oldZoomFactor,
        newZoomFactor,
        zoomSettings: {mode: 'automatic', scope: 'per-origin'},
      });
    });

    wc.once('destroyed', () => {
      this.unregisterTab(tabId);
    });
  }

  private getWindowTabs(windowId: number): TrackedBrowserTab[] {
    const result: TrackedBrowserTab[] = [];
    for (const tab of this.tabsByWebContentsId.values()) {
      if (!tab.webContents.isDestroyed() && !tab.window.isDestroyed() && tab.window.id === windowId) {
        result.push(tab);
      }
    }
    return result;
  }

  private buildTabObject(tracked: TrackedBrowserTab): Record<string, any> {
    const wc = tracked.webContents;
    const winId = tracked.window.isDestroyed() ? -1 : tracked.window.id;
    const windowTabs = this.getWindowTabs(winId);
    const index = Math.max(0, windowTabs.indexOf(tracked));
    const isActive = this.activeWebContentsByWindow.get(winId) === tracked.webContentsId;
    const url = wc.isDestroyed() ? tracked.lastUrl : wc.getURL() || tracked.lastUrl;
    const title = wc.isDestroyed() ? tracked.lastTitle : wc.getTitle() || tracked.lastTitle;
    const bounds = tracked.window.isDestroyed() ? {width: 1280, height: 800} : tracked.window.getContentBounds();

    return {
      id: tracked.webContentsId,
      index,
      windowId: winId,
      highlighted: isActive,
      active: isActive,
      pinned: false,
      incognito: false,
      selected: isActive,
      discarded: false,
      autoDiscardable: false,
      groupId: -1,
      url,
      title,
      favIconUrl: tracked.lastFavIcon || undefined,
      status: wc.isDestroyed() ? 'complete' : wc.isLoading() ? 'loading' : 'complete',
      audible: wc.isDestroyed() ? false : wc.isCurrentlyAudible(),
      mutedInfo: {muted: wc.isDestroyed() ? false : wc.audioMuted},
      width: bounds.width,
      height: bounds.height,
    };
  }

  private buildWindowObject(win: BrowserWindow, populate = false): Record<string, any> {
    const bounds = win.getBounds();
    const state = win.isFullScreen()
      ? 'fullscreen'
      : win.isMaximized()
        ? 'maximized'
        : win.isMinimized()
          ? 'minimized'
          : 'normal';

    const obj: Record<string, any> = {
      id: win.id,
      focused: win.isFocused(),
      top: bounds.y,
      left: bounds.x,
      width: bounds.width,
      height: bounds.height,
      incognito: false,
      type: 'normal',
      state,
      alwaysOnTop: win.isAlwaysOnTop(),
    };

    if (populate) {
      obj.tabs = this.getWindowTabs(win.id).map(t => this.buildTabObject(t));
    }
    return obj;
  }

  // ==================== Action State Store ====================

  private getOrCreateActionStore(extensionId: string): StoredActionState {
    let store = this.actionStateByExt.get(extensionId);
    if (!store) {
      store = {global: {}, byTab: new Map()};
      this.actionStateByExt.set(extensionId, store);
    }
    return store;
  }

  public getActionStateForExtension(extensionId: string, webContentsId?: number): BrowserExtensionActionState | null {
    const meta = this.callbacks.getExtensionMeta(extensionId);
    if (!meta) return null;

    const store = this.actionStateByExt.get(extensionId);
    const tabOverride = webContentsId !== undefined ? store?.byTab.get(webContentsId) : undefined;
    const globalOverride = store?.global;
    const manifest = meta.manifest;

    const isPageActionOnly =
      manifest.manifestVersion === 2 && !manifest.raw.browser_action && Boolean(manifest.raw.page_action);
    const defaultEnabled = !isPageActionOnly;

    const title = tabOverride?.title ?? globalOverride?.title ?? manifest.defaultTitle ?? meta.name;
    const badgeText = tabOverride?.badgeText ?? globalOverride?.badgeText ?? '';
    const badgeBackgroundColor = tabOverride?.badgeBackgroundColor ?? globalOverride?.badgeBackgroundColor ?? '#3b82f6';
    const badgeTextColor = tabOverride?.badgeTextColor ?? globalOverride?.badgeTextColor ?? '#ffffff';
    const iconUrl = tabOverride?.iconUrl ?? globalOverride?.iconUrl ?? meta.iconUrl;
    const popupPath =
      tabOverride?.popupPath !== undefined
        ? tabOverride.popupPath
        : globalOverride?.popupPath !== undefined
          ? globalOverride.popupPath
          : manifest.popupPath;
    const enabled = tabOverride?.enabled ?? globalOverride?.enabled ?? defaultEnabled;

    const normalizedPopup = popupPath ? popupPath.replace(/^\/+/, '') : '';
    const popupUrl = normalizedPopup ? `chrome-extension://${extensionId}/${normalizedPopup}` : undefined;

    return {
      extensionId,
      title,
      badgeText,
      badgeBackgroundColor,
      badgeTextColor,
      iconUrl,
      popupUrl,
      hasPopup: Boolean(popupUrl),
      enabled,
    };
  }

  public getSidePanelState(
    extensionId: string,
    tabId?: number,
  ): {path?: string; enabled: boolean; openOnClick: boolean} {
    const meta = this.callbacks.getExtensionMeta(extensionId);
    const sp = this.sidePanelByExt.get(extensionId);
    const manifestDefaultPath = meta?.manifest.raw?.side_panel?.default_path as string | undefined;
    const tabOpts = tabId !== undefined ? sp?.byTab.get(tabId) : undefined;

    return {
      path: tabOpts?.path ?? sp?.defaultPath ?? manifestDefaultPath,
      enabled: tabOpts?.enabled ?? sp?.defaultEnabled ?? Boolean(manifestDefaultPath),
      openOnClick: sp?.openPanelOnActionClick ?? false,
    };
  }

  // ==================== Context Menus Store ====================

  public getContextMenuItems(webContents: WebContents, params: ContextMenuParams): BrowserExtensionContextMenuItem[] {
    const contextTypes = getContextTypesFromParams(params);
    const targetUrl = params.srcURL || params.linkURL || '';
    const documentUrl = params.frameURL || params.pageURL || webContents.getURL() || '';
    const result: BrowserExtensionContextMenuItem[] = [];

    for (const [extensionId, entriesMap] of this.contextMenusByExt.entries()) {
      if (!webContents.session.extensions.getExtension(extensionId)) continue;
      const meta = this.callbacks.getExtensionMeta(extensionId);
      if (!meta) continue;

      const matching: ContextMenuEntry[] = [];
      for (const entry of entriesMap.values()) {
        if (!entry.visible) continue;
        const inContext = entry.contexts.some(ctx => contextTypes.has(ctx));
        if (!inContext) continue;

        if (entry.documentUrlPatterns && entry.documentUrlPatterns.length > 0 && documentUrl) {
          if (!entry.documentUrlPatterns.some(pat => matchesChromeUrlPattern(pat, documentUrl))) {
            continue;
          }
        }
        if (entry.targetUrlPatterns && entry.targetUrlPatterns.length > 0 && targetUrl) {
          if (!entry.targetUrlPatterns.some(pat => matchesChromeUrlPattern(pat, targetUrl))) {
            continue;
          }
        }
        matching.push(entry);
      }

      if (matching.length === 0) continue;

      const byId = new Map<string, BrowserExtensionContextMenuItem>();
      for (const entry of matching) {
        byId.set(entry.id, {
          id: entry.id,
          extensionId,
          extensionName: meta.name,
          extensionIcon: meta.iconUrl,
          title: formatContextMenuTitle(entry.title, params),
          type: entry.type,
          checked: entry.checked,
          enabled: entry.enabled,
          visible: entry.visible,
          parentId: entry.parentId,
        });
      }

      const roots: BrowserExtensionContextMenuItem[] = [];
      for (const item of byId.values()) {
        if (item.parentId && byId.has(item.parentId)) {
          const parent = byId.get(item.parentId)!;
          if (!parent.children) parent.children = [];
          parent.children.push(item);
        } else {
          roots.push(item);
        }
      }

      result.push(...roots);
    }

    return result;
  }

  public handleContextMenuClick(payload: {
    extensionId: string;
    menuItemId: string;
    webContentsId: number;
    params: ContextMenuParams;
  }): void {
    const {extensionId, menuItemId, webContentsId, params} = payload;
    const entries = this.contextMenusByExt.get(extensionId);
    const entry = entries?.get(String(menuItemId));

    let wasChecked: boolean | undefined;
    let checked: boolean | undefined;

    if (entry) {
      if (entry.type === 'checkbox') {
        wasChecked = Boolean(entry.checked);
        entry.checked = !wasChecked;
        checked = entry.checked;
      } else if (entry.type === 'radio') {
        wasChecked = Boolean(entry.checked);
        for (const sibling of entries!.values()) {
          if (sibling.type === 'radio' && sibling.parentId === entry.parentId) {
            sibling.checked = sibling.id === entry.id;
          }
        }
        checked = true;
      }
    }

    const tracked = this.tabsByWebContentsId.get(webContentsId);
    const tab = tracked ? this.buildTabObject(tracked) : this.getActiveTabObject();

    const clickInfo: Record<string, any> = {
      menuItemId: String(menuItemId),
      parentMenuItemId: entry?.parentId,
      mediaType: params?.mediaType && params.mediaType !== 'none' ? params.mediaType : undefined,
      linkUrl: params?.linkURL || undefined,
      srcUrl: params?.srcURL || undefined,
      pageUrl: params?.pageURL || tab?.url || undefined,
      frameUrl: params?.frameURL || undefined,
      frameId: 0,
      selectionText: params?.selectionText || undefined,
      editable: Boolean(params?.isEditable),
      wasChecked,
      checked,
    };

    this.emitEvent(extensionId, 'contextMenus.onClicked', clickInfo, tab);
  }

  // ==================== Storage Inspector ====================

  private resolveStorageResponse(res: {
    requestId: string;
    ok: boolean;
    data?: BrowserExtensionStorageSnapshot;
    error?: string;
  }): void {
    if (!res?.requestId) return;
    const pending = this.pendingStorageRequests.get(res.requestId);
    if (!pending) return;
    clearTimeout(pending.timer);
    this.pendingStorageRequests.delete(res.requestId);

    if (res.ok) {
      pending.resolve(res.data);
    } else {
      pending.reject(new Error(res.error || 'Storage request failed'));
    }
  }

  private async sendStorageInspectorCommand(
    ses: Session,
    extensionId: string,
    op: 'get' | 'clear',
    area?: 'local' | 'sync' | 'session' | 'all',
  ): Promise<BrowserExtensionStorageSnapshot | void> {
    const requestId = randomUUID();
    const payload = {requestId, op, area};

    // 1. Try MV3 service worker first
    const meta = this.callbacks.getExtensionMeta(extensionId);
    let targetWorker: ServiceWorkerMain | undefined;
    if (meta?.manifest.hasServiceWorker) {
      targetWorker = await this.ensureServiceWorker(ses, extensionId);
    }

    // 2. Fall back to any open extension WebContents (MV2 background page, popup, or options tab)
    let targetFrame: WebContents | undefined;
    if (!targetWorker) {
      const prefix = `chrome-extension://${extensionId}/`;
      const {webContents} = await import('electron');
      targetFrame = webContents
        .getAllWebContents()
        .find(wc => !wc.isDestroyed() && wc.session === ses && wc.getURL().startsWith(prefix));
    }

    if (!targetWorker && !targetFrame) {
      return op === 'get' ? {local: {}, sync: {}, session: {}} : undefined;
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingStorageRequests.delete(requestId);
        resolve(op === 'get' ? {local: {}, sync: {}, session: {}} : undefined);
      }, 4000);

      this.pendingStorageRequests.set(requestId, {resolve, reject, timer});

      try {
        if (targetWorker && !targetWorker.isDestroyed()) {
          targetWorker.send(EXT_STORAGE_REQ_CHANNEL, payload);
        } else if (targetFrame && !targetFrame.isDestroyed()) {
          targetFrame.send(EXT_STORAGE_REQ_CHANNEL, payload);
        }
      } catch {
        clearTimeout(timer);
        this.pendingStorageRequests.delete(requestId);
        resolve(op === 'get' ? {local: {}, sync: {}, session: {}} : undefined);
      }
    });
  }

  public async inspectExtensionStorage(ses: Session, extensionId: string): Promise<BrowserExtensionStorageSnapshot> {
    const res = await this.sendStorageInspectorCommand(ses, extensionId, 'get');
    return res ?? {local: {}, sync: {}, session: {}};
  }

  public async clearExtensionStorage(
    ses: Session,
    extensionId: string,
    area: 'local' | 'sync' | 'session' | 'all' = 'all',
  ): Promise<void> {
    await this.sendStorageInspectorCommand(ses, extensionId, 'clear', area);
  }

  // ==================== Central API Dispatcher ====================

  private async handleInvoke(caller: CallerContext, method: string, args: any[]): Promise<any> {
    const [ns, fn] = method.split('.');

    switch (ns) {
      case 'runtime':
        return this.handleRuntime(caller, fn, args);
      case 'extension':
        return this.handleExtension(caller, fn);
      case 'action':
        return this.handleAction(caller, fn, args);
      case 'contextMenus':
        return this.handleContextMenus(caller, fn, args);
      case 'tabs':
        return this.handleTabs(caller, fn, args);
      case 'windows':
        return this.handleWindows(caller, fn, args);
      case 'webNavigation':
        return this.handleWebNavigation(fn, args);
      case 'cookies':
        return this.handleCookies(caller, fn, args);
      case 'notifications':
        return this.handleNotifications(caller, fn, args);
      case 'commands':
        return this.handleCommands(caller, fn);
      case 'permissions':
        return this.handlePermissions(caller, fn, args);
      case 'sidePanel':
        return this.handleSidePanel(caller, fn, args);
      case 'privacy':
        return this.handlePrivacy(caller, fn, args);
      case 'browsingData':
        return this.handleBrowsingData(caller, fn, args);
      case 'downloads':
        return this.downloadsBridge.handleApiCall(caller.extensionId, caller.session, fn, args);
      default:
        throw new Error(`Unsupported extension API method: ${method}`);
    }
  }

  private sendToCaller(caller: CallerContext, eventName: string, ...args: any[]): void {
    if (caller.type === 'frame') {
      if (caller.webContents && !caller.webContents.isDestroyed()) {
        caller.webContents.send(EXT_EVENT_CHANNEL, eventName, ...args);
      }
      return;
    }
    void this.sendEventToServiceWorker(caller.session, caller.extensionId, eventName, args);
  }

  private async handleRuntime(caller: CallerContext, fn: string, args: any[]): Promise<any> {
    switch (fn) {
      case 'openOptionsPage':
        await this.callbacks.openOptionsPage(caller.extensionId);
        return undefined;
      case 'sendNativeMessage': {
        const hostName = String(args[0] ?? '');
        const message = args[1];
        return this.nativeMessaging.sendNativeMessage(caller.extensionId, hostName, message);
      }
      case 'connectNative': {
        const portId = String(args[0] ?? '');
        const hostName = String(args[1] ?? '');
        if (!portId) throw new Error('Invalid native port ID');

        if (caller.type === 'frame' && caller.webContents && !caller.webContents.isDestroyed()) {
          const wc = caller.webContents;
          let ports = this.frameNativePorts.get(wc);
          if (!ports) {
            ports = new Set<string>();
            this.frameNativePorts.set(wc, ports);
            wc.once('destroyed', () => {
              const owned = this.frameNativePorts.get(wc);
              if (owned) {
                for (const id of owned) {
                  this.nativeMessaging.disconnectPort(id);
                }
                owned.clear();
              }
            });
          }
          ports.add(portId);
        }

        this.nativeMessaging.connectNative(
          portId,
          caller.extensionId,
          hostName,
          msg => this.sendToCaller(caller, 'runtime.nativePortMessage', portId, msg),
          errorMessage => {
            if (caller.type === 'frame' && caller.webContents) {
              this.frameNativePorts.get(caller.webContents)?.delete(portId);
            }
            this.sendToCaller(caller, 'runtime.nativePortDisconnect', portId, errorMessage);
          },
        );
        return undefined;
      }
      case 'nativePortPostMessage': {
        const portId = String(args[0] ?? '');
        this.nativeMessaging.postMessage(portId, args[1]);
        return undefined;
      }
      case 'nativePortDisconnect': {
        const portId = String(args[0] ?? '');
        if (caller.type === 'frame' && caller.webContents) {
          this.frameNativePorts.get(caller.webContents)?.delete(portId);
        }
        this.nativeMessaging.disconnectPort(portId);
        return undefined;
      }
      default:
        throw new Error(`Unsupported runtime.${fn}`);
    }
  }

  private handleExtension(caller: CallerContext, fn: string): boolean {
    if (fn === 'isAllowedFileSchemeAccess') {
      return Boolean(this.callbacks.getExtensionMeta(caller.extensionId)?.allowFileAccess);
    }
    if (fn === 'isAllowedIncognitoAccess') {
      return false;
    }
    throw new Error(`Unsupported extension.${fn}`);
  }

  private async handleAction(caller: CallerContext, fn: string, args: any[]): Promise<any> {
    const extId = caller.extensionId;
    const store = this.getOrCreateActionStore(extId);
    const details = (args[0] && typeof args[0] === 'object' ? args[0] : {}) as Record<string, any>;

    const setField = (tabId: number | undefined, key: keyof ActionOverride, val: any) => {
      if (typeof tabId === 'number' && tabId >= 0) {
        let tabMap = store.byTab.get(tabId);
        if (!tabMap) {
          tabMap = {};
          store.byTab.set(tabId, tabMap);
        }
        (tabMap as any)[key] = val;
      } else {
        (store.global as any)[key] = val;
      }
      this.callbacks.onActionStatesChanged();
    };

    switch (fn) {
      case 'setTitle':
        setField(details.tabId, 'title', typeof details.title === 'string' ? details.title : '');
        return undefined;
      case 'getTitle': {
        const state = this.getActionStateForExtension(extId, details.tabId);
        return state?.title ?? '';
      }
      case 'setPopup':
        setField(details.tabId, 'popupPath', typeof details.popup === 'string' ? details.popup : '');
        return undefined;
      case 'getPopup': {
        const state = this.getActionStateForExtension(extId, details.tabId);
        return state?.popupUrl ?? '';
      }
      case 'setBadgeText':
        setField(details.tabId, 'badgeText', typeof details.text === 'string' ? details.text : '');
        return undefined;
      case 'getBadgeText': {
        const state = this.getActionStateForExtension(extId, details.tabId);
        return state?.badgeText ?? '';
      }
      case 'setBadgeBackgroundColor':
        setField(details.tabId, 'badgeBackgroundColor', normalizeColor(details.color));
        return undefined;
      case 'getBadgeBackgroundColor': {
        const state = this.getActionStateForExtension(extId, details.tabId);
        return state?.badgeBackgroundColor ?? '#3b82f6';
      }
      case 'setBadgeTextColor':
        setField(details.tabId, 'badgeTextColor', normalizeColor(details.color));
        return undefined;
      case 'getBadgeTextColor': {
        const state = this.getActionStateForExtension(extId, details.tabId);
        return state?.badgeTextColor ?? '#ffffff';
      }
      case 'setIcon': {
        let iconUrl: string | undefined;
        if (typeof details.imageData === 'string' && details.imageData) {
          iconUrl = details.imageData;
        } else if (details.imageData && typeof details.imageData === 'object') {
          iconUrl = pickBestValueFromMap<string>(details.imageData, 32);
        } else if (details.path) {
          const meta = this.callbacks.getExtensionMeta(extId);
          if (meta) {
            const relPath =
              typeof details.path === 'string' ? details.path : pickBestValueFromMap<string>(details.path, 32);
            if (relPath) {
              iconUrl = await readIconPathToDataUrl(meta.installPath, relPath);
            }
          }
        }
        if (iconUrl) {
          setField(details.tabId, 'iconUrl', iconUrl);
        }
        return undefined;
      }
      case 'enable': {
        const tabId = typeof args[0] === 'number' ? args[0] : details.tabId;
        setField(tabId, 'enabled', true);
        return undefined;
      }
      case 'disable': {
        const tabId = typeof args[0] === 'number' ? args[0] : details.tabId;
        setField(tabId, 'enabled', false);
        return undefined;
      }
      case 'isEnabled': {
        const tabId = typeof args[0] === 'number' ? args[0] : details.tabId;
        const state = this.getActionStateForExtension(extId, tabId);
        return state?.enabled ?? true;
      }
      case 'openPopup': {
        await this.callbacks.openPopupFromApi(extId, details.windowId);
        return undefined;
      }
      case 'getUserSettings':
        return {isOnToolbar: true};
      default:
        throw new Error(`Unsupported action.${fn}`);
    }
  }

  private handleContextMenus(caller: CallerContext, fn: string, args: any[]): any {
    const extId = caller.extensionId;

    switch (fn) {
      case 'create': {
        const props = (args[0] || {}) as Record<string, any>;
        const id = String(props.id ?? randomUUID());
        const type = (['normal', 'checkbox', 'radio', 'separator'].includes(props.type) ? props.type : 'normal') as
          'normal' | 'checkbox' | 'radio' | 'separator';
        const contexts = Array.isArray(props.contexts) && props.contexts.length > 0 ? props.contexts : ['page'];

        let map = this.contextMenusByExt.get(extId);
        if (!map) {
          map = new Map();
          this.contextMenusByExt.set(extId, map);
        }

        map.set(id, {
          id,
          parentId: props.parentId !== undefined ? String(props.parentId) : undefined,
          type,
          title: typeof props.title === 'string' ? props.title : '',
          checked: typeof props.checked === 'boolean' ? props.checked : undefined,
          contexts,
          enabled: props.enabled !== false,
          visible: props.visible !== false,
          documentUrlPatterns: Array.isArray(props.documentUrlPatterns) ? props.documentUrlPatterns : undefined,
          targetUrlPatterns: Array.isArray(props.targetUrlPatterns) ? props.targetUrlPatterns : undefined,
        });
        this.syncPersistedMenusForExtension(extId);
        return id;
      }
      case 'update': {
        const id = String(args[0]);
        const props = (args[1] || {}) as Record<string, any>;
        const entry = this.contextMenusByExt.get(extId)?.get(id);
        if (!entry) return undefined;

        if (typeof props.title === 'string') entry.title = props.title;
        if (['normal', 'checkbox', 'radio', 'separator'].includes(props.type)) entry.type = props.type;
        if (typeof props.checked === 'boolean') entry.checked = props.checked;
        if (Array.isArray(props.contexts) && props.contexts.length > 0) entry.contexts = props.contexts;
        if (typeof props.enabled === 'boolean') entry.enabled = props.enabled;
        if (typeof props.visible === 'boolean') entry.visible = props.visible;
        if (props.parentId !== undefined) entry.parentId = String(props.parentId);
        if (Array.isArray(props.documentUrlPatterns)) entry.documentUrlPatterns = props.documentUrlPatterns;
        if (Array.isArray(props.targetUrlPatterns)) entry.targetUrlPatterns = props.targetUrlPatterns;
        this.syncPersistedMenusForExtension(extId);
        return undefined;
      }
      case 'remove': {
        const id = String(args[0]);
        const map = this.contextMenusByExt.get(extId);
        if (map) {
          map.delete(id);
          // Also remove orphaned children
          for (const [childId, entry] of map.entries()) {
            if (entry.parentId === id) map.delete(childId);
          }
          this.syncPersistedMenusForExtension(extId);
        }
        return undefined;
      }
      case 'removeAll': {
        this.contextMenusByExt.delete(extId);
        this.syncPersistedMenusForExtension(extId);
        return undefined;
      }
      default:
        throw new Error(`Unsupported contextMenus.${fn}`);
    }
  }

  private resolveExtensionUrl(extensionId: string, rawUrl: string): string {
    if (!rawUrl) return 'about:blank';
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rawUrl)) return rawUrl;
    const cleaned = rawUrl.replace(/^\/+/, '');
    return `chrome-extension://${extensionId}/${cleaned}`;
  }

  private getCurrentWindowIdForCaller(caller: CallerContext): number {
    if (caller.webContents && !caller.webContents.isDestroyed()) {
      const win = BrowserWindow.fromWebContents(caller.webContents);
      if (win && !win.isDestroyed()) {
        const parent = win.getParentWindow();
        return parent && !parent.isDestroyed() ? parent.id : win.id;
      }
    }
    if (this.lastFocusedWindowId !== null) return this.lastFocusedWindowId;
    const mainWin = classHolder.appManager?.getMainWindow();
    return mainWin && !mainWin.isDestroyed() ? mainWin.id : -1;
  }

  private async handleTabs(caller: CallerContext, fn: string, args: any[]): Promise<any> {
    switch (fn) {
      case 'get': {
        const tabId = Number(args[0]);
        const tracked = this.tabsByWebContentsId.get(tabId);
        if (!tracked) throw new Error(`No tab with id: ${tabId}`);
        return this.buildTabObject(tracked);
      }
      case 'getCurrent': {
        if (caller.webContents) {
          const tracked = this.tabsByWebContentsId.get(caller.webContents.id);
          if (tracked) return this.buildTabObject(tracked);
        }
        return undefined;
      }
      case 'query': {
        const queryInfo = (args[0] || {}) as Record<string, any>;
        const currentWinId = this.getCurrentWindowIdForCaller(caller);
        const lastFocusedId = this.lastFocusedWindowId ?? currentWinId;

        const tabs = Array.from(this.tabsByWebContentsId.values())
          .filter(t => !t.webContents.isDestroyed() && t.webContents.session === caller.session)
          .map(t => this.buildTabObject(t));

        return tabs.filter(tab => {
          if (typeof queryInfo.active === 'boolean' && tab.active !== queryInfo.active) return false;
          if (typeof queryInfo.highlighted === 'boolean' && tab.highlighted !== queryInfo.highlighted) return false;
          if (typeof queryInfo.pinned === 'boolean' && tab.pinned !== queryInfo.pinned) return false;
          if (typeof queryInfo.audible === 'boolean' && tab.audible !== queryInfo.audible) return false;
          if (typeof queryInfo.muted === 'boolean' && tab.mutedInfo?.muted !== queryInfo.muted) return false;
          if (typeof queryInfo.status === 'string' && tab.status !== queryInfo.status) return false;
          if (typeof queryInfo.index === 'number' && tab.index !== queryInfo.index) return false;

          if (queryInfo.currentWindow === true && tab.windowId !== currentWinId) return false;
          if (queryInfo.currentWindow === false && tab.windowId === currentWinId) return false;
          if (queryInfo.lastFocusedWindow === true && tab.windowId !== lastFocusedId) return false;
          if (queryInfo.lastFocusedWindow === false && tab.windowId === lastFocusedId) return false;

          if (typeof queryInfo.windowId === 'number') {
            const targetWinId = queryInfo.windowId === -2 ? currentWinId : queryInfo.windowId;
            if (tab.windowId !== targetWinId) return false;
          }

          if (queryInfo.url) {
            const patterns = Array.isArray(queryInfo.url) ? queryInfo.url : [queryInfo.url];
            if (!patterns.some((pat: string) => matchesChromeUrlPattern(pat, tab.url || ''))) return false;
          }

          if (typeof queryInfo.title === 'string') {
            if (!matchesGlob(queryInfo.title, tab.title || '')) return false;
          }

          return true;
        });
      }
      case 'create': {
        const props = (args[0] || {}) as Record<string, any>;
        const targetUrl = props.url ? this.resolveExtensionUrl(caller.extensionId, String(props.url)) : 'about:blank';
        if (/^javascript:/i.test(targetUrl)) {
          throw new Error('Cannot open javascript: URLs via chrome.tabs.create');
        }

        const waitForNewTab = new Promise<TrackedBrowserTab | null>(resolve => {
          const timer = setTimeout(() => resolve(null), 1200);
          const onCreated = (tab: TrackedBrowserTab) => {
            clearTimeout(timer);
            resolve(tab);
          };
          this.tabCreatedWaiters.push(onCreated);
        });

        applicationIpc.send.onNewTab(targetUrl, props.active === false);
        const mainWin = classHolder.appManager?.getMainWindow();
        if (props.active !== false && mainWin && !mainWin.isDestroyed()) {
          if (mainWin.isMinimized()) mainWin.restore();
          mainWin.focus();
        }

        const created = await waitForNewTab;
        if (created) return this.buildTabObject(created);

        return {
          id: -1,
          index: 0,
          windowId: mainWin && !mainWin.isDestroyed() ? mainWin.id : -1,
          active: props.active !== false,
          highlighted: props.active !== false,
          pinned: false,
          incognito: false,
          url: targetUrl,
          title: '',
          status: 'loading',
        };
      }
      case 'update': {
        let tabId: number | undefined;
        let props: Record<string, any>;
        if (typeof args[0] === 'number') {
          tabId = args[0];
          props = args[1] || {};
        } else {
          tabId = this.getActiveWebContentsId();
          props = args[0] || {};
        }

        const tracked = tabId !== undefined ? this.tabsByWebContentsId.get(tabId) : undefined;
        if (!tracked || tracked.webContents.isDestroyed()) {
          throw new Error(`No tab with id: ${String(tabId)}`);
        }

        if (typeof props.url === 'string') {
          const targetUrl = this.resolveExtensionUrl(caller.extensionId, props.url);
          if (/^javascript:/i.test(targetUrl)) {
            throw new Error('Cannot navigate to javascript: URLs via chrome.tabs.update');
          }
          await tracked.webContents.loadURL(targetUrl).catch(() => {});
        }
        if (typeof props.muted === 'boolean') {
          tracked.webContents.setAudioMuted(props.muted);
          this.emitEvent(
            null,
            'tabs.onUpdated',
            tracked.webContentsId,
            {mutedInfo: {muted: props.muted}},
            this.buildTabObject(tracked),
          );
        }
        if (props.active === true || props.highlighted === true) {
          tracked.webContents.focus();
          this.setActiveBrowser(tracked.browserId, tracked.tabId ?? null, tracked.window);
        }

        return this.buildTabObject(tracked);
      }
      case 'move': {
        const isArray = Array.isArray(args[0]);
        const ids = isArray ? (args[0] as unknown[]).map(Number) : [Number(args[0])];
        const moved = ids
          .map(id => this.tabsByWebContentsId.get(id))
          .filter((t): t is TrackedBrowserTab => Boolean(t && !t.webContents.isDestroyed()))
          .map(t => this.buildTabObject(t));
        return isArray ? moved : (moved[0] ?? null);
      }
      case 'remove': {
        const ids = Array.isArray(args[0]) ? args[0].map(Number) : [Number(args[0])];
        for (const id of ids) {
          const tracked = this.tabsByWebContentsId.get(id);
          if (!tracked) continue;
          if (tracked.tabId) {
            contextMenuIpc.send.onRemoveTab(tracked.tabId);
          } else if (tracked.windowType === 'main') {
            classHolder.browserManager?.removeBrowser(tracked.browserId);
          }
        }
        return undefined;
      }
      case 'duplicate': {
        const tabId = Number(args[0]);
        const tracked = this.tabsByWebContentsId.get(tabId);
        if (!tracked || tracked.webContents.isDestroyed()) {
          throw new Error(`No tab with id: ${tabId}`);
        }
        return this.handleTabs(caller, 'create', [{url: tracked.webContents.getURL(), active: true}]);
      }
      case 'reload': {
        const tabId = typeof args[0] === 'number' ? args[0] : this.getActiveWebContentsId();
        const tracked = tabId !== undefined ? this.tabsByWebContentsId.get(tabId) : undefined;
        if (tracked && !tracked.webContents.isDestroyed()) {
          tracked.webContents.reload();
        }
        return undefined;
      }
      case 'goBack': {
        const tabId = typeof args[0] === 'number' ? args[0] : this.getActiveWebContentsId();
        const tracked = tabId !== undefined ? this.tabsByWebContentsId.get(tabId) : undefined;
        if (tracked && !tracked.webContents.isDestroyed() && tracked.webContents.navigationHistory.canGoBack()) {
          tracked.webContents.navigationHistory.goBack();
        }
        return undefined;
      }
      case 'goForward': {
        const tabId = typeof args[0] === 'number' ? args[0] : this.getActiveWebContentsId();
        const tracked = tabId !== undefined ? this.tabsByWebContentsId.get(tabId) : undefined;
        if (tracked && !tracked.webContents.isDestroyed() && tracked.webContents.navigationHistory.canGoForward()) {
          tracked.webContents.navigationHistory.goForward();
        }
        return undefined;
      }
      case 'captureVisibleTab': {
        let windowId: number | undefined;
        let opts: {format?: 'png' | 'jpeg'; quality?: number} = {};
        if (typeof args[0] === 'number') {
          windowId = args[0];
          opts = args[1] || {};
        } else if (args[0] && typeof args[0] === 'object') {
          opts = args[0];
        }

        const resolvedWinId =
          windowId === undefined || windowId === -2 ? this.getCurrentWindowIdForCaller(caller) : windowId;
        const activeWcId = this.activeWebContentsByWindow.get(resolvedWinId) ?? this.getActiveWebContentsId();
        const tracked = activeWcId !== undefined ? this.tabsByWebContentsId.get(activeWcId) : undefined;
        if (!tracked || tracked.webContents.isDestroyed()) {
          throw new Error('No visible tab available to capture');
        }

        const image = await tracked.webContents.capturePage();
        if (opts.format === 'jpeg') {
          const quality = typeof opts.quality === 'number' ? Math.max(0, Math.min(100, opts.quality)) : 92;
          return `data:image/jpeg;base64,${image.toJPEG(quality).toString('base64')}`;
        }
        return image.toDataURL();
      }
      case 'insertCSS': {
        let tabId: number | undefined;
        let details: {code?: string; file?: string; cssOrigin?: 'user' | 'author'};
        if (typeof args[0] === 'number') {
          tabId = args[0];
          details = args[1] || {};
        } else {
          tabId = this.getActiveWebContentsId();
          details = args[0] || {};
        }

        const tracked = tabId !== undefined ? this.tabsByWebContentsId.get(tabId) : undefined;
        if (!tracked || tracked.webContents.isDestroyed()) {
          throw new Error(`No tab with id: ${String(tabId)}`);
        }

        let css = typeof details.code === 'string' ? details.code : '';
        if (!css && typeof details.file === 'string') {
          const meta = this.callbacks.getExtensionMeta(caller.extensionId);
          if (meta) {
            const absPath = resolveSafeExtensionPath(meta.installPath, details.file);
            if (absPath) {
              css = await fs.promises.readFile(absPath, 'utf8');
            }
          }
        }
        if (css) {
          const cssOrigin = details.cssOrigin === 'user' ? 'user' : 'author';
          const key = await tracked.webContents.insertCSS(css, {cssOrigin});
          const mapKey = `${caller.extensionId}:${tracked.webContentsId}`;
          const list = this.insertedCssKeys.get(mapKey) ?? [];
          list.push(key);
          this.insertedCssKeys.set(mapKey, list);
        }
        return undefined;
      }
      case 'removeCSS': {
        const tabId = typeof args[0] === 'number' ? args[0] : this.getActiveWebContentsId();
        const tracked = tabId !== undefined ? this.tabsByWebContentsId.get(tabId) : undefined;
        if (!tracked || tracked.webContents.isDestroyed()) return undefined;
        const mapKey = `${caller.extensionId}:${tracked.webContentsId}`;
        const keys = this.insertedCssKeys.get(mapKey);
        if (keys) {
          for (const key of keys) {
            await tracked.webContents.removeInsertedCSS(key).catch(() => {});
          }
          this.insertedCssKeys.delete(mapKey);
        }
        return undefined;
      }
      default:
        throw new Error(`Unsupported tabs.${fn}`);
    }
  }

  private getTrackedWindows(): BrowserWindow[] {
    const windows = new Set<BrowserWindow>();
    const mainWin = classHolder.appManager?.getMainWindow();
    if (mainWin && !mainWin.isDestroyed()) windows.add(mainWin);
    const qwWin = classHolder.quickWindowManager?.getWindow();
    if (qwWin && !qwWin.isDestroyed()) windows.add(qwWin);
    for (const tab of this.tabsByWebContentsId.values()) {
      if (!tab.window.isDestroyed()) windows.add(tab.window);
    }
    return Array.from(windows);
  }

  private async handleWindows(caller: CallerContext, fn: string, args: any[]): Promise<any> {
    const findWindow = (id: number): BrowserWindow | undefined => {
      const targetId = id === -2 ? this.getCurrentWindowIdForCaller(caller) : id;
      return this.getTrackedWindows().find(w => w.id === targetId);
    };

    switch (fn) {
      case 'get': {
        const winId = Number(args[0]);
        const queryInfo = (args[1] || {}) as {populate?: boolean};
        const win = findWindow(winId);
        if (!win) throw new Error(`No window with id: ${winId}`);
        return this.buildWindowObject(win, Boolean(queryInfo.populate));
      }
      case 'getCurrent': {
        const queryInfo = (args[0] || {}) as {populate?: boolean};
        const win = findWindow(-2) ?? this.getTrackedWindows()[0];
        if (!win) throw new Error('No current window available');
        return this.buildWindowObject(win, Boolean(queryInfo.populate));
      }
      case 'getLastFocused': {
        const queryInfo = (args[0] || {}) as {populate?: boolean};
        const win =
          (this.lastFocusedWindowId !== null ? findWindow(this.lastFocusedWindowId) : undefined) ??
          this.getTrackedWindows()[0];
        if (!win) throw new Error('No focused window available');
        return this.buildWindowObject(win, Boolean(queryInfo.populate));
      }
      case 'getAll': {
        const queryInfo = (args[0] || {}) as {populate?: boolean};
        return this.getTrackedWindows().map(w => this.buildWindowObject(w, Boolean(queryInfo.populate)));
      }
      case 'create': {
        const createData = (args[0] || {}) as Record<string, any>;
        const urls: string[] = Array.isArray(createData.url)
          ? createData.url.map((u: string) => this.resolveExtensionUrl(caller.extensionId, u))
          : typeof createData.url === 'string'
            ? [this.resolveExtensionUrl(caller.extensionId, createData.url)]
            : [];

        if (createData.type === 'popup' || createData.type === 'panel') {
          const popupWin = new BrowserWindow({
            width: typeof createData.width === 'number' ? createData.width : 500,
            height: typeof createData.height === 'number' ? createData.height : 640,
            x: typeof createData.left === 'number' ? createData.left : undefined,
            y: typeof createData.top === 'number' ? createData.top : undefined,
            autoHideMenuBar: true,
            webPreferences: {
              session: caller.session,
              sandbox: true,
              contextIsolation: true,
              nodeIntegration: false,
            },
          });
          this.observeWindow(popupWin);
          if (urls[0]) {
            void popupWin.loadURL(urls[0]).catch(() => {});
          }
          const winObj = this.buildWindowObject(popupWin, false);
          this.emitEvent(null, 'windows.onCreated', winObj);
          return winObj;
        }

        for (const u of urls) {
          applicationIpc.send.onNewTab(u, createData.focused === false);
        }
        const mainWin = classHolder.appManager?.getMainWindow();
        if (mainWin && !mainWin.isDestroyed()) {
          if (createData.focused !== false) mainWin.focus();
          return this.buildWindowObject(mainWin, true);
        }
        return null;
      }
      case 'update': {
        const winId = Number(args[0]);
        const updateInfo = (args[1] || {}) as Record<string, any>;
        const win = findWindow(winId);
        if (!win) throw new Error(`No window with id: ${winId}`);

        if (updateInfo.focused === true) win.focus();
        if (updateInfo.state === 'minimized') win.minimize();
        else if (updateInfo.state === 'maximized') win.maximize();
        else if (updateInfo.state === 'fullscreen') win.setFullScreen(true);
        else if (updateInfo.state === 'normal') {
          if (win.isFullScreen()) win.setFullScreen(false);
          if (win.isMaximized()) win.unmaximize();
          if (win.isMinimized()) win.restore();
        }
        const bounds = win.getBounds();
        if (
          typeof updateInfo.left === 'number' ||
          typeof updateInfo.top === 'number' ||
          typeof updateInfo.width === 'number' ||
          typeof updateInfo.height === 'number'
        ) {
          win.setBounds({
            x: typeof updateInfo.left === 'number' ? updateInfo.left : bounds.x,
            y: typeof updateInfo.top === 'number' ? updateInfo.top : bounds.y,
            width: typeof updateInfo.width === 'number' ? updateInfo.width : bounds.width,
            height: typeof updateInfo.height === 'number' ? updateInfo.height : bounds.height,
          });
        }
        return this.buildWindowObject(win, false);
      }
      case 'remove': {
        const winId = Number(args[0]);
        const win = findWindow(winId);
        const mainWin = classHolder.appManager?.getMainWindow();
        // Prevent extensions from accidentally closing the main LynxHub window
        if (win && win !== mainWin && !win.isDestroyed()) {
          win.close();
        }
        return undefined;
      }
      default:
        throw new Error(`Unsupported windows.${fn}`);
    }
  }

  private handleWebNavigation(fn: string, args: any[]): any {
    const details = (args[0] || {}) as {tabId?: number; frameId?: number};
    const tracked = typeof details.tabId === 'number' ? this.tabsByWebContentsId.get(details.tabId) : undefined;
    if (!tracked || tracked.webContents.isDestroyed()) {
      return fn === 'getAllFrames' ? [] : null;
    }

    const mainFrame = tracked.webContents.mainFrame;
    const frames = [
      {
        frameId: 0,
        parentFrameId: -1,
        processId: tracked.webContents.getProcessId(),
        url: mainFrame.url,
        errorOccurred: false,
      },
      ...mainFrame.framesInSubtree
        .filter(f => f !== mainFrame)
        .map(f => ({
          frameId: f.routingId,
          parentFrameId: f.parent === mainFrame ? 0 : (f.parent?.routingId ?? 0),
          processId: f.processId,
          url: f.url,
          errorOccurred: false,
        })),
    ];

    if (fn === 'getAllFrames') return frames;
    if (fn === 'getFrame') {
      const targetId = details.frameId ?? 0;
      return frames.find(f => f.frameId === targetId) ?? null;
    }
    throw new Error(`Unsupported webNavigation.${fn}`);
  }

  private async handleCookies(caller: CallerContext, fn: string, args: any[]): Promise<any> {
    const cookies = caller.session.cookies;
    const details = (args[0] || {}) as Record<string, any>;

    switch (fn) {
      case 'get': {
        if (!details.url || !details.name) return null;
        const list = await cookies.get({url: String(details.url), name: String(details.name)});
        return list.length > 0 ? mapElectronCookieToChrome(list[0]) : null;
      }
      case 'getAll': {
        const filter: Electron.CookiesGetFilter = {};
        if (typeof details.url === 'string') filter.url = details.url;
        if (typeof details.name === 'string') filter.name = details.name;
        if (typeof details.domain === 'string') filter.domain = details.domain;
        if (typeof details.path === 'string') filter.path = details.path;
        if (typeof details.secure === 'boolean') filter.secure = details.secure;
        if (typeof details.session === 'boolean') filter.session = details.session;
        const list = await cookies.get(filter);
        return list.map(mapElectronCookieToChrome);
      }
      case 'set': {
        const setDetails: Electron.CookiesSetDetails = {
          url: String(details.url),
          name: details.name,
          value: details.value,
          domain: details.domain,
          path: details.path,
          secure: details.secure,
          httpOnly: details.httpOnly,
          expirationDate: details.expirationDate,
          sameSite: details.sameSite,
        };
        await cookies.set(setDetails);
        const list = await cookies.get({url: setDetails.url, name: setDetails.name});
        return list.length > 0 ? mapElectronCookieToChrome(list[0]) : null;
      }
      case 'remove': {
        const url = String(details.url);
        const name = String(details.name);
        await cookies.remove(url, name);
        return {url, name, storeId: '0'};
      }
      case 'getAllCookieStores': {
        const tabIds = Array.from(this.tabsByWebContentsId.values())
          .filter(t => t.webContents.session === caller.session)
          .map(t => t.webContentsId);
        return [{id: '0', tabIds}];
      }
      default:
        throw new Error(`Unsupported cookies.${fn}`);
    }
  }

  private handleNotifications(caller: CallerContext, fn: string, args: any[]): any {
    const extId = caller.extensionId;
    let map = this.notificationsByExt.get(extId);
    if (!map) {
      map = new Map();
      this.notificationsByExt.set(extId, map);
    }

    switch (fn) {
      case 'create': {
        let notifId: string;
        let options: Record<string, any>;
        if (typeof args[0] === 'string') {
          notifId = args[0] || randomUUID();
          options = args[1] || {};
        } else {
          notifId = randomUUID();
          options = args[0] || {};
        }

        if (Notification.isSupported()) {
          const notif = new Notification({
            title: String(options.title || ''),
            body: String(options.message || ''),
            silent: Boolean(options.silent),
          });
          notif.on('click', () => this.emitEvent(extId, 'notifications.onClicked', notifId));
          notif.on('close', () => {
            map!.delete(notifId);
            this.emitEvent(extId, 'notifications.onClosed', notifId, true);
          });
          notif.show();
          map.set(notifId, {notification: notif, options});
        }
        return notifId;
      }
      case 'update': {
        const notifId = String(args[0]);
        const options = args[1] || {};
        const existing = map.get(notifId);
        if (!existing) return false;
        existing.notification.close();
        const merged = {...existing.options, ...options};
        if (Notification.isSupported()) {
          const notif = new Notification({
            title: String(merged.title || ''),
            body: String(merged.message || ''),
            silent: Boolean(merged.silent),
          });
          notif.on('click', () => this.emitEvent(extId, 'notifications.onClicked', notifId));
          notif.on('close', () => {
            map!.delete(notifId);
            this.emitEvent(extId, 'notifications.onClosed', notifId, true);
          });
          notif.show();
          map.set(notifId, {notification: notif, options: merged});
        }
        return true;
      }
      case 'clear': {
        const notifId = String(args[0]);
        const existing = map.get(notifId);
        if (!existing) return false;
        existing.notification.close();
        map.delete(notifId);
        this.emitEvent(extId, 'notifications.onClosed', notifId, false);
        return true;
      }
      case 'getAll': {
        const all: Record<string, boolean> = {};
        for (const id of map.keys()) all[id] = true;
        return all;
      }
      case 'getPermissionLevel':
        return Notification.isSupported() ? 'granted' : 'denied';
      default:
        throw new Error(`Unsupported notifications.${fn}`);
    }
  }

  private handleCommands(caller: CallerContext, fn: string): BrowserExtensionCommand[] {
    if (fn === 'getAll') {
      return this.callbacks.getExtensionMeta(caller.extensionId)?.manifest.commands ?? [];
    }
    throw new Error(`Unsupported commands.${fn}`);
  }

  public async triggerCommand(extensionId: string, commandName: string): Promise<boolean> {
    if (
      commandName === '_execute_action' ||
      commandName === '_execute_browser_action' ||
      commandName === '_execute_page_action'
    ) {
      await this.callbacks.triggerActionForExtension(extensionId);
      return true;
    }

    const activeTab = this.getActiveTabObject();
    this.emitEvent(extensionId, 'commands.onCommand', commandName, activeTab);
    return true;
  }

  private async handlePermissions(caller: CallerContext, fn: string, args: any[]): Promise<any> {
    const extId = caller.extensionId;
    const req = (args[0] || {}) as {permissions?: string[]; origins?: string[]};

    switch (fn) {
      case 'getAll':
        return this.callbacks.getPermissions(extId);
      case 'contains': {
        const current = this.callbacks.getPermissions(extId);
        const hasPerms = !req.permissions || req.permissions.every(p => current.permissions.includes(p));
        const hasOrigins =
          !req.origins ||
          req.origins.every(
            origin =>
              current.origins.includes(origin) ||
              current.origins.includes('<all_urls>') ||
              current.origins.includes('*://*/*'),
          );
        return hasPerms && hasOrigins;
      }
      case 'request': {
        const perms = Array.isArray(req.permissions) ? req.permissions : [];
        const origins = Array.isArray(req.origins) ? req.origins : [];
        const granted = await this.callbacks.grantPermissions(extId, perms, origins);
        if (granted) {
          this.emitEvent(extId, 'permissions.onAdded', {permissions: perms, origins});
        }
        return granted;
      }
      case 'remove': {
        const perms = Array.isArray(req.permissions) ? req.permissions : [];
        const origins = Array.isArray(req.origins) ? req.origins : [];
        const removed = await this.callbacks.revokePermissions(extId, perms, origins);
        if (removed) {
          this.emitEvent(extId, 'permissions.onRemoved', {permissions: perms, origins});
        }
        return removed;
      }
      default:
        throw new Error(`Unsupported permissions.${fn}`);
    }
  }

  private async handleSidePanel(caller: CallerContext, fn: string, args: any[]): Promise<any> {
    const extId = caller.extensionId;
    let sp = this.sidePanelByExt.get(extId);
    if (!sp) {
      const defaultPath = this.callbacks.getExtensionMeta(extId)?.manifest.raw?.side_panel?.default_path;
      sp = {
        defaultPath: typeof defaultPath === 'string' ? defaultPath : undefined,
        defaultEnabled: Boolean(defaultPath),
        openPanelOnActionClick: false,
        byTab: new Map(),
      };
      this.sidePanelByExt.set(extId, sp);
    }

    const opts = (args[0] || {}) as Record<string, any>;

    switch (fn) {
      case 'setOptions': {
        if (typeof opts.tabId === 'number') {
          const prev = sp.byTab.get(opts.tabId) ?? {};
          sp.byTab.set(opts.tabId, {
            path: typeof opts.path === 'string' ? opts.path : prev.path,
            enabled: typeof opts.enabled === 'boolean' ? opts.enabled : prev.enabled,
          });
        } else {
          if (typeof opts.path === 'string') sp.defaultPath = opts.path;
          if (typeof opts.enabled === 'boolean') sp.defaultEnabled = opts.enabled;
        }
        return undefined;
      }
      case 'getOptions': {
        const state = this.getSidePanelState(extId, typeof opts.tabId === 'number' ? opts.tabId : undefined);
        return {path: state.path, enabled: state.enabled};
      }
      case 'setPanelBehavior': {
        if (typeof opts.openPanelOnActionClick === 'boolean') {
          sp.openPanelOnActionClick = opts.openPanelOnActionClick;
        }
        return undefined;
      }
      case 'getPanelBehavior':
        return {openPanelOnActionClick: sp.openPanelOnActionClick};
      case 'open': {
        const state = this.getSidePanelState(extId, typeof opts.tabId === 'number' ? opts.tabId : undefined);
        if (state.path) {
          await this.callbacks.openExtensionPage(extId, state.path);
        }
        return undefined;
      }
      default:
        throw new Error(`Unsupported sidePanel.${fn}`);
    }
  }

  private handlePrivacy(caller: CallerContext, fn: string, args: any[]): any {
    const category = String(args[0] ?? '');
    const key = String(args[1] ?? '');
    const mapKey = `${category}.${key}`;

    switch (fn) {
      case 'get': {
        const defaultValue = args[2];
        const hasOverride = this.privacyValues.has(mapKey);
        return {
          value: hasOverride ? this.privacyValues.get(mapKey) : defaultValue,
          levelOfControl: hasOverride ? 'controlled_by_this_extension' : 'controllable_by_this_extension',
        };
      }
      case 'set': {
        const details = (args[2] || {}) as {value?: unknown};
        this.privacyValues.set(mapKey, details.value);
        this.emitEvent(caller.extensionId, `privacy.${category}.${key}.onChange`, {
          value: details.value,
          levelOfControl: 'controlled_by_this_extension',
        });
        return undefined;
      }
      case 'clear': {
        const defaultValue = args[2];
        this.privacyValues.delete(mapKey);
        this.emitEvent(caller.extensionId, `privacy.${category}.${key}.onChange`, {
          value: defaultValue,
          levelOfControl: 'controllable_by_this_extension',
        });
        return undefined;
      }
      default:
        throw new Error(`Unsupported privacy.${fn}`);
    }
  }

  private async handleBrowsingData(caller: CallerContext, fn: string, args: any[]): Promise<any> {
    const ses = caller.session;
    switch (fn) {
      case 'settings':
        return {
          options: {since: 0, originTypes: {unprotectedWeb: true}},
          dataToRemove: {},
          dataRemovalPermitted: {
            cache: true,
            cookies: true,
            downloads: true,
            history: true,
            localStorage: true,
          },
        };
      case 'removeCache':
        await ses.clearCache();
        return undefined;
      case 'removeCookies':
        await ses.clearData({dataTypes: ['cookies']});
        return undefined;
      case 'removeLocalStorage':
        await ses.clearData({dataTypes: ['localStorage']});
        return undefined;
      case 'removeDownloads':
      case 'removeHistory':
        return undefined;
      case 'remove': {
        const dataToRemove = (args[1] || {}) as Record<string, boolean>;
        const dataTypes: Array<
          | 'backgroundFetch'
          | 'cache'
          | 'cookies'
          | 'downloads'
          | 'fileSystems'
          | 'indexedDB'
          | 'localStorage'
          | 'serviceWorkers'
          | 'webSQL'
        > = [];
        if (dataToRemove.cache || dataToRemove.cacheStorage) dataTypes.push('cache');
        if (dataToRemove.cookies) dataTypes.push('cookies');
        if (dataToRemove.localStorage) dataTypes.push('localStorage');
        if (dataToRemove.indexedDB) dataTypes.push('indexedDB');
        if (dataToRemove.serviceWorkers) dataTypes.push('serviceWorkers');
        if (dataToRemove.fileSystems) dataTypes.push('fileSystems');
        if (dataToRemove.webSQL) dataTypes.push('webSQL');
        if (dataTypes.length > 0) {
          await ses.clearData({dataTypes});
        }
        return undefined;
      }
      default:
        throw new Error(`Unsupported browsingData.${fn}`);
    }
  }
}
