import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import {browserExtensionsChannels} from '@lynx_common/consts/ipcChannels/browserExtensions';
import type {
  BrowserExtensionActionState,
  BrowserExtensionContextMenuItem,
  BrowserExtensionError,
  BrowserExtensionInfo,
  BrowserExtensionInstallProgress,
  BrowserExtensionRecord,
  BrowserExtensionsSettings,
  BrowserExtensionStorageSnapshot,
  BrowserExtensionStorePreview,
  BrowserExtensionUpdateConfig,
} from '@lynx_common/types/browserExtensions';
import {isDev} from '@lynx_common/utils';
import {applicationIpc} from '@lynx_main/ipc/application';
import {sendToMain} from '@lynx_main/ipc/sender';
import classHolder from '@lynx_main/managers/classHolder';
import {getAppDirectory} from '@lynx_main/managers/dataFolder';
import {
  app,
  BrowserWindow,
  type ContextMenuParams,
  dialog,
  type DownloadItem,
  type Extension,
  type Session,
  session,
  shell,
  type WebContents,
  webContents,
} from 'electron';

import ChromeExtensionApiBridge, {type ExtensionBridgeMetadata} from './apiBridge';
import {
  checkStoreUpdate,
  downloadStoreCrx,
  type ExtensionStoreSource,
  fetchStorePreview,
  installFromArchiveBuffer,
  installFromFilePath,
  parseStoreInput,
  validateUnpackedDirectory,
} from './crxInstaller';
import type {WillDownloadInterceptOptions, WillDownloadInterceptResult} from './downloadsBridge';
import {
  type ParsedExtensionManifest,
  readAndParseManifest,
  resolveExtensionIconDataUrl,
  resolveSafeExtensionPath,
} from './manifestUtils';
import ExtensionPopupManager, {type ExtensionPopupAnchor} from './popupManager';

const BROWSER_SESSION_PARTITION = 'persist:lynxhub_browser';
const QUICKWEB_ISOLATED_PARTITION = 'persist:lynxhub_quickweb';
const FRAME_PRELOAD_ID = 'lynxhub-chrome-ext-frame';
const SW_PRELOAD_ID = 'lynxhub-chrome-ext-sw';
const MAX_ERRORS_PER_EXT = 100;
const AUTO_UPDATE_STARTUP_DELAY_MS = 60_000;
const AUTO_UPDATE_INTERVAL_MS = 6 * 60 * 60 * 1000;

interface UpdateStatusEntry {
  updateAvailable: boolean;
  latestVersion?: string;
  downloadUrl?: string;
}

/**
 * Coordinates Chrome & Microsoft Edge browser extensions in Electron 45:
 * preload registration, session loading, SQLite persistence, store/CRX/unpacked installation,
 * popup/options lifecycle, MV3 service worker diagnostics, and renderer IPC broadcasts.
 */
export default class BrowserExtensionManager {
  private readonly apiBridge: ChromeExtensionApiBridge;
  private readonly popupManager: ExtensionPopupManager;
  private readonly registeredPreloadSessions = new WeakSet<Session>();
  private readonly monitoredWorkerSessions = new WeakSet<Session>();
  private readonly manifestCache = new Map<string, ParsedExtensionManifest>();
  private readonly iconCache = new Map<string, string | undefined>();
  private readonly loadErrors = new Map<string, string>();
  private readonly errorsByExt = new Map<string, BrowserExtensionError[]>();
  private readonly swStatusByExt = new Map<string, 'running' | 'stopped' | 'starting' | 'stopping'>();
  private readonly swVersionToExtId = new Map<number, string>();
  private readonly updateStatusByExt = new Map<string, UpdateStatusEntry>();

  private initialized = false;
  private autoUpdateDelayTimer: NodeJS.Timeout | undefined;
  private autoUpdateIntervalTimer: NodeJS.Timeout | undefined;

  constructor() {
    this.popupManager = new ExtensionPopupManager(openExtensionId => {
      this.broadcast(browserExtensionsChannels.onPopupStateChanged, openExtensionId);
    });

    this.apiBridge = new ChromeExtensionApiBridge({
      getExtensionMeta: id => this.getExtensionBridgeMeta(id),
      getExtensionsRootDir: () => this.getExtensionsRootDir(),
      getDefaultDownloadDir: () =>
        classHolder.browserDownloadManager?.getDownloadLocation() || path.join(app.getPath('downloads'), 'LynxHub'),
      openOptionsPage: id => this.openOptionsPage(id),
      openExtensionPage: (id, relPath) => this.openExtensionPage(id, relPath),
      openPopupFromApi: (id, windowId) => this.openPopupFromExtensionApi(id, windowId),
      onActionStatesChanged: () => this.broadcastActionStates(),
      getPermissions: id => this.getEffectivePermissions(id),
      grantPermissions: (id, perms, origins) => this.grantOptionalPermissions(id, perms, origins),
      revokePermissions: (id, perms, origins) => this.revokeOptionalPermissions(id, perms, origins),
      triggerActionForExtension: id => this.triggerActionWithoutAnchor(id),
    });
  }

  private getBrowserSession(): Session {
    return session.fromPartition(BROWSER_SESSION_PARTITION);
  }

  private getQuickWebIsolatedSession(): Session {
    return session.fromPartition(QUICKWEB_ISOLATED_PARTITION);
  }

  private getPreloadPath(): string {
    return path.join(__dirname, '../preload/chromeExtension.cjs');
  }

  private getExtensionsRootDir(): string {
    return getAppDirectory('BrowserExtensions');
  }

  private getLocale(): string {
    return classHolder.storageManager?.getData('app')?.language || app.getLocale() || 'en';
  }

  private isQuickWebIsolated(): boolean {
    const qw = classHolder.storageManager?.getData('quickWeb');
    return Boolean(qw?.enabled && qw?.sessionType === 'isolated');
  }

  private ensurePreloadsRegistered(ses: Session): void {
    if (this.registeredPreloadSessions.has(ses)) return;
    this.registeredPreloadSessions.add(ses);

    const preloadPath = this.getPreloadPath();
    if (!fs.existsSync(preloadPath)) {
      console.warn(`[BrowserExtensionManager] Preload script not found at ${preloadPath}`);
    }

    const existingIds = new Set(ses.getPreloadScripts().map(s => s.id));
    if (!existingIds.has(FRAME_PRELOAD_ID)) {
      ses.registerPreloadScript({
        id: FRAME_PRELOAD_ID,
        type: 'frame',
        filePath: preloadPath,
        matches: ['chrome-extension://*/*'],
      });
    }
    if (!existingIds.has(SW_PRELOAD_ID)) {
      ses.registerPreloadScript({
        id: SW_PRELOAD_ID,
        type: 'service-worker',
        filePath: preloadPath,
        matches: ['chrome-extension://*/*'],
      });
    }
  }

  private monitorSession(ses: Session): void {
    if (this.monitoredWorkerSessions.has(ses)) return;
    this.monitoredWorkerSessions.add(ses);

    this.apiBridge.attachSession(ses);

    ses.serviceWorkers.on('running-status-changed', details => {
      let extId = this.swVersionToExtId.get(details.versionId);
      if (!extId) {
        try {
          const info = ses.serviceWorkers.getInfoFromVersionID(details.versionId);
          extId = this.extractExtensionId(info?.scope || info?.scriptUrl);
          if (extId) this.swVersionToExtId.set(details.versionId, extId);
        } catch {
          const worker = ses.serviceWorkers.getWorkerFromVersionID(details.versionId);
          extId = this.extractExtensionId(worker?.scope || worker?.scriptURL);
          if (extId) this.swVersionToExtId.set(details.versionId, extId);
        }
      }

      if (extId) {
        this.swStatusByExt.set(extId, details.runningStatus);
        if (details.runningStatus === 'stopped') {
          this.swVersionToExtId.delete(details.versionId);
        }
        void this.broadcastListChanged();
      }
    });

    ses.serviceWorkers.on('console-message', (_event, details) => {
      let extId = this.swVersionToExtId.get(details.versionId);
      if (!extId) {
        extId = this.extractExtensionId(details.sourceUrl);
        if (!extId) {
          try {
            const info = ses.serviceWorkers.getInfoFromVersionID(details.versionId);
            extId = this.extractExtensionId(info?.scope || info?.scriptUrl);
          } catch {
            // Ignored
          }
        }
        if (extId) this.swVersionToExtId.set(details.versionId, extId);
      }

      if (!extId) return;
      const level: 'error' | 'warning' | 'log' = details.level >= 3 ? 'error' : details.level === 2 ? 'warning' : 'log';
      this.recordError(extId, level, details.message, details.sourceUrl, details.lineNumber);
    });

    ses.extensions.on('extension-unloaded', (_event, ext) => {
      this.apiBridge.clearExtensionState(ext.id);
      this.swStatusByExt.delete(ext.id);
    });
  }

  private extractExtensionId(url?: string): string | undefined {
    if (!url || !url.startsWith('chrome-extension://')) return undefined;
    try {
      return new URL(url).hostname.toLowerCase() || undefined;
    } catch {
      return undefined;
    }
  }

  private recordError(
    extensionId: string,
    level: 'error' | 'warning' | 'log',
    message: string,
    source?: string,
    line?: number,
  ): void {
    const entry: BrowserExtensionError = {
      id: randomUUID(),
      timestamp: Date.now(),
      level,
      message,
      source: source || undefined,
      line: typeof line === 'number' && line > 0 ? line : undefined,
    };

    const list = this.errorsByExt.get(extensionId) ?? [];
    list.push(entry);
    if (list.length > MAX_ERRORS_PER_EXT) {
      list.splice(0, list.length - MAX_ERRORS_PER_EXT);
    }
    this.errorsByExt.set(extensionId, list);

    this.broadcast(browserExtensionsChannels.onErrorAdded, extensionId, entry);
  }

  /**
   * Initializes extension preloads and loads all enabled browser extensions from SQLite.
   * Must be called after app.whenReady() and before browser/QuickWeb views are created.
   */
  public async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    await fs.promises.mkdir(this.getExtensionsRootDir(), {recursive: true}).catch(() => {});

    this.apiBridge.initGlobalIpc();
    await this.apiBridge.loadPersistedContextMenus();

    const browserSession = this.getBrowserSession();
    // Register preloads BEFORE any loadExtension() call so MV3 service workers receive them on boot
    this.ensurePreloadsRegistered(browserSession);
    this.monitorSession(browserSession);

    const settings = this.getSettings();
    const records = classHolder.storageManager.getBrowserExtensions();

    if (settings.enabled) {
      for (const record of records) {
        if (record.enabled) {
          await this.loadRecordIntoSession(record, browserSession);
        } else {
          await this.cacheManifestAndIcon(record);
        }
      }

      if (settings.enableInQuickWeb && this.isQuickWebIsolated()) {
        await this.syncIsolatedQuickWebSession();
      }
    } else {
      for (const record of records) {
        await this.cacheManifestAndIcon(record);
      }
    }

    this.scheduleAutoUpdates();

    app.on('before-quit', () => {
      this.popupManager.close();
      this.apiBridge.dispose();
      if (this.autoUpdateDelayTimer) clearTimeout(this.autoUpdateDelayTimer);
      if (this.autoUpdateIntervalTimer) clearInterval(this.autoUpdateIntervalTimer);
    });
  }

  private scheduleAutoUpdates(): void {
    if (this.autoUpdateDelayTimer) clearTimeout(this.autoUpdateDelayTimer);
    if (this.autoUpdateIntervalTimer) clearInterval(this.autoUpdateIntervalTimer);

    const runIfEnabled = () => {
      const settings = this.getSettings();
      if (!settings.enabled || !settings.autoUpdate) return;
      void this.updateAllAutoUpdatableExtensions().catch(err => {
        console.warn('[BrowserExtensionManager] Background update check failed:', err);
      });
    };

    this.autoUpdateDelayTimer = setTimeout(runIfEnabled, AUTO_UPDATE_STARTUP_DELAY_MS);
    this.autoUpdateIntervalTimer = setInterval(runIfEnabled, AUTO_UPDATE_INTERVAL_MS);
  }

  private async cacheManifestAndIcon(record: BrowserExtensionRecord): Promise<ParsedExtensionManifest | undefined> {
    try {
      const manifest = await readAndParseManifest(record.installPath, this.getLocale());
      this.manifestCache.set(record.id, manifest);
      const iconUrl = await resolveExtensionIconDataUrl(record.installPath, manifest);
      this.iconCache.set(record.id, iconUrl);
      return manifest;
    } catch (error) {
      this.loadErrors.set(record.id, error instanceof Error ? error.message : String(error));
      return undefined;
    }
  }

  private async loadRecordIntoSession(record: BrowserExtensionRecord, ses: Session): Promise<Extension | null> {
    const manifest = await this.cacheManifestAndIcon(record);
    if (!manifest) return null;

    try {
      const existing = ses.extensions.getExtension(record.id);
      if (existing) {
        ses.extensions.removeExtension(record.id);
      }

      const loaded = await ses.extensions.loadExtension(record.installPath, {
        allowFileAccess: Boolean(record.allowFileAccess),
      });

      this.loadErrors.delete(record.id);
      this.apiBridge.restoreContextMenusForExtension(record.id);

      // Wake MV3 service worker immediately so action/contextMenus listeners register right away
      if (manifest.hasServiceWorker) {
        void ses.serviceWorkers.startWorkerForScope(loaded.url).catch(() => {});
      }

      // Recover contextMenus for extensions whose onInstalled did not fire on loadExtension()
      void this.apiBridge.ensureContextMenusInitialized(ses, record.id, manifest).catch(() => {});

      return loaded;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.loadErrors.set(record.id, message);
      this.recordError(record.id, 'error', `Failed to load extension: ${message}`);
      console.warn(`[BrowserExtensionManager] Failed to load "${record.name}" (${record.id}):`, message);
      return null;
    }
  }

  private async syncIsolatedQuickWebSession(): Promise<void> {
    const settings = this.getSettings();
    const qwSes = this.getQuickWebIsolatedSession();
    const shouldRun = settings.enabled && settings.enableInQuickWeb && this.isQuickWebIsolated();

    if (!shouldRun) {
      for (const ext of qwSes.extensions.getAllExtensions()) {
        try {
          qwSes.extensions.removeExtension(ext.id);
        } catch {
          // Ignored
        }
      }
      return;
    }

    this.ensurePreloadsRegistered(qwSes);
    this.monitorSession(qwSes);

    const records = classHolder.storageManager.getBrowserExtensions();
    const allowedIds = new Set(records.filter(r => r.enabled && r.allowInQuickWeb).map(r => r.id));

    for (const loaded of qwSes.extensions.getAllExtensions()) {
      if (!allowedIds.has(loaded.id)) {
        qwSes.extensions.removeExtension(loaded.id);
      }
    }

    for (const record of records) {
      if (allowedIds.has(record.id) && !qwSes.extensions.getExtension(record.id)) {
        await this.loadRecordIntoSession(record, qwSes);
      }
    }
  }

  public async ensureQuickWebSession(ses: Session): Promise<void> {
    if (ses === this.getBrowserSession()) return;
    if (ses === this.getQuickWebIsolatedSession()) {
      await this.syncIsolatedQuickWebSession();
    }
  }

  // ==================== Bridge & Tab Integration ====================

  public hasLoadedExtensions(): boolean {
    return this.getBrowserSession().extensions.getAllExtensions().length > 0;
  }

  public isPopupOpen(): boolean {
    return this.popupManager.isOpen();
  }

  public registerBrowserTab(info: {
    browserId: string;
    tabId?: string;
    windowType: 'main' | 'quickweb';
    webContents: WebContents;
    window: BrowserWindow;
  }): void {
    this.apiBridge.registerTab(info);
  }

  public unregisterBrowserTab(webContentsId: number): void {
    this.apiBridge.unregisterTab(webContentsId);
  }

  public setActiveBrowser(payload: {browserId: string | null; tabId: string | null}): void {
    this.apiBridge.setActiveBrowser(payload.browserId, payload.tabId);
  }

  public setActiveBrowserView(browserId: string, win?: BrowserWindow): void {
    this.apiBridge.setActiveBrowser(browserId, null, win);
  }

  public getContextMenuItems(webContents: WebContents, params: ContextMenuParams): BrowserExtensionContextMenuItem[] {
    if (!this.getSettings().enabled) return [];
    return this.apiBridge.getContextMenuItems(webContents, params);
  }

  public clickContextMenuItem(payload: {
    extensionId: string;
    menuItemId: string;
    webContentsId: number;
    params: ContextMenuParams;
  }): void {
    this.apiBridge.handleContextMenuClick(payload);
  }

  public handleWillDownload(
    item: DownloadItem,
    webContents: WebContents,
    options: WillDownloadInterceptOptions,
  ): WillDownloadInterceptResult {
    if (!this.getSettings().enabled) {
      return {intercepted: false};
    }
    return this.apiBridge.handleWillDownload(item, webContents, options);
  }

  public setDownloadFinalSavePath(downloadId: number, finalPath: string): void {
    this.apiBridge.setDownloadFinalSavePath(downloadId, finalPath);
  }

  public notifyCreatedNavigationTarget(details: {
    sourceTabId: number;
    sourceProcessId: number;
    sourceFrameId: number;
    url: string;
    tabId: number;
    timeStamp: number;
  }): void {
    if (!this.getSettings().enabled) return;
    this.apiBridge.notifyCreatedNavigationTarget(details);
  }

  private getExtensionBridgeMeta(extensionId: string): ExtensionBridgeMetadata | undefined {
    const record = classHolder.storageManager.getBrowserExtension(extensionId);
    const manifest = this.manifestCache.get(extensionId);
    if (!record || !manifest) return undefined;
    return {
      id: record.id,
      name: manifest.name || record.name,
      installPath: record.installPath,
      allowFileAccess: Boolean(record.allowFileAccess),
      iconUrl: this.iconCache.get(extensionId),
      manifest,
    };
  }

  private getEffectivePermissions(extensionId: string): {permissions: string[]; origins: string[]} {
    const record = classHolder.storageManager.getBrowserExtension(extensionId);
    const manifest = this.manifestCache.get(extensionId);
    const perms = new Set<string>(manifest?.permissions ?? []);
    const origins = new Set<string>(manifest?.hostPermissions ?? []);

    for (const p of record?.grantedPermissions ?? []) {
      if (p === '<all_urls>' || p.includes('://')) {
        origins.add(p);
      } else {
        perms.add(p);
      }
    }
    return {permissions: Array.from(perms), origins: Array.from(origins)};
  }

  private async grantOptionalPermissions(extensionId: string, perms: string[], origins: string[]): Promise<boolean> {
    const record = classHolder.storageManager.getBrowserExtension(extensionId);
    if (!record) return false;
    const next = Array.from(new Set([...record.grantedPermissions, ...perms, ...origins]));
    classHolder.storageManager.updateBrowserExtension(extensionId, {grantedPermissions: next});
    await this.broadcastListChanged();
    return true;
  }

  private async revokeOptionalPermissions(extensionId: string, perms: string[], origins: string[]): Promise<boolean> {
    const record = classHolder.storageManager.getBrowserExtension(extensionId);
    if (!record) return false;
    const removeSet = new Set([...perms, ...origins]);
    const next = record.grantedPermissions.filter(p => !removeSet.has(p));
    classHolder.storageManager.updateBrowserExtension(extensionId, {grantedPermissions: next});
    await this.broadcastListChanged();
    return true;
  }

  // ==================== Hydration & Broadcasts ====================

  private getServiceWorkerStatus(
    extensionId: string,
    manifest: ParsedExtensionManifest | undefined,
    loaded: boolean,
  ): BrowserExtensionInfo['serviceWorkerStatus'] {
    if (!manifest?.hasServiceWorker) return 'none';
    if (!loaded) return 'stopped';

    const ses = this.getBrowserSession();
    const scopePrefix = `chrome-extension://${extensionId}/`;
    const running = ses.serviceWorkers.getAllRunning();
    for (const info of Object.values(running)) {
      if (info.scope === scopePrefix || info.scope.startsWith(scopePrefix)) {
        return 'running';
      }
    }

    return this.swStatusByExt.get(extensionId) ?? 'stopped';
  }

  private async hydrateRecord(record: BrowserExtensionRecord): Promise<BrowserExtensionInfo> {
    let manifest = this.manifestCache.get(record.id);
    if (!manifest && fs.existsSync(record.installPath)) {
      manifest = await this.cacheManifestAndIcon(record);
    }

    const ses = this.getBrowserSession();
    const loadedExt = ses.extensions.getExtension(record.id);
    const loaded = Boolean(loadedExt);
    const iconUrl = this.iconCache.get(record.id);
    const optionsUrl = manifest?.optionsPath ? `chrome-extension://${record.id}/${manifest.optionsPath}` : undefined;
    const popupUrl = manifest?.popupPath ? `chrome-extension://${record.id}/${manifest.popupPath}` : undefined;
    const updateStatus = this.updateStatusByExt.get(record.id);

    return {
      ...record,
      name: manifest?.name || record.name,
      version: manifest?.version || record.version,
      description: manifest?.description ?? record.description,
      author: manifest?.author,
      homepageUrl: manifest?.homepageUrl,
      manifestVersion: manifest?.manifestVersion ?? 3,
      loaded,
      iconUrl,
      optionsUrl,
      hasOptionsPage: Boolean(optionsUrl),
      popupUrl,
      hasPopup: Boolean(popupUrl),
      defaultTitle: manifest?.defaultTitle || manifest?.name || record.name,
      permissions: manifest?.permissions ?? [],
      optionalPermissions: manifest?.optionalPermissions ?? [],
      hostPermissions: manifest?.hostPermissions ?? [],
      contentScriptMatches: manifest?.contentScriptMatches ?? [],
      commands: manifest?.commands ?? [],
      serviceWorkerStatus: this.getServiceWorkerStatus(record.id, manifest, loaded),
      hasBackgroundPage: Boolean(manifest?.hasBackgroundPage),
      errors: [...(this.errorsByExt.get(record.id) ?? [])],
      loadError: this.loadErrors.get(record.id),
      updateAvailable: updateStatus?.updateAvailable,
      latestVersion: updateStatus?.latestVersion,
    };
  }

  private broadcast(channel: string, ...args: any[]): void {
    const mainWin = classHolder.appManager?.getMainWindow();
    if (mainWin && !mainWin.isDestroyed() && !mainWin.webContents.isDestroyed()) {
      sendToMain(channel, ...args);
    }
    const qwWin = classHolder.quickWindowManager?.getWindow();
    if (qwWin && !qwWin.isDestroyed() && !qwWin.webContents.isDestroyed()) {
      classHolder.quickWindowManager?.sendMessage(channel, ...args);
    }
    const childWc = classHolder.childWindowManager?.getWebContent();
    if (childWc && !childWc.isDestroyed()) {
      classHolder.childWindowManager?.sendMessage(channel, ...args);
    }
  }

  private async broadcastListChanged(): Promise<BrowserExtensionInfo[]> {
    const list = await this.getAll();
    this.broadcast(browserExtensionsChannels.onListChanged, list);
    return list;
  }

  private broadcastActionStates(): void {
    const states = this.getActionStates();
    this.broadcast(browserExtensionsChannels.onActionStatesChanged, states);
  }

  private emitInstallProgress(progress: BrowserExtensionInstallProgress | null): void {
    this.broadcast(browserExtensionsChannels.onInstallProgress, progress);
  }

  // ==================== Public IPC Operations ====================

  public async getAll(): Promise<BrowserExtensionInfo[]> {
    const records = classHolder.storageManager.getBrowserExtensions();
    return Promise.all(records.map(r => this.hydrateRecord(r)));
  }

  public async getOne(id: string): Promise<BrowserExtensionInfo | null> {
    const record = classHolder.storageManager.getBrowserExtension(id);
    if (!record) return null;
    return this.hydrateRecord(record);
  }

  public getSettings(): BrowserExtensionsSettings {
    const browserData = classHolder.storageManager.getData('browser');
    return (
      browserData.extensions ?? {
        enabled: true,
        autoUpdate: true,
        enableInQuickWeb: true,
        developerMode: false,
      }
    );
  }

  public async updateSettings(patch: Partial<BrowserExtensionsSettings>): Promise<BrowserExtensionsSettings> {
    const prev = this.getSettings();
    const next: BrowserExtensionsSettings = {...prev, ...patch};
    classHolder.storageManager.updateData('browser', {extensions: next});

    const browserSession = this.getBrowserSession();
    if (patch.enabled !== undefined && patch.enabled !== prev.enabled) {
      if (next.enabled) {
        const records = classHolder.storageManager.getBrowserExtensions();
        for (const record of records) {
          if (record.enabled) {
            await this.loadRecordIntoSession(record, browserSession);
          }
        }
      } else {
        this.popupManager.close();
        for (const ext of browserSession.extensions.getAllExtensions()) {
          browserSession.extensions.removeExtension(ext.id);
        }
      }
    }

    if (patch.enableInQuickWeb !== undefined || patch.enabled !== undefined) {
      await this.syncIsolatedQuickWebSession();
    }

    if (patch.autoUpdate !== undefined) {
      this.scheduleAutoUpdates();
    }

    this.broadcast(browserExtensionsChannels.onSettingsChanged, next);
    await this.broadcastListChanged();
    this.broadcastActionStates();
    return next;
  }

  public async previewStoreExtension(
    input: string,
    preferredSource?: ExtensionStoreSource,
  ): Promise<BrowserExtensionStorePreview> {
    const parsed = parseStoreInput(input, preferredSource);
    return fetchStorePreview(parsed.id, parsed.source);
  }

  private async finalizeInstall(params: {
    extensionId: string;
    version: string;
    installPath: string;
    parsedManifest: ParsedExtensionManifest;
    iconUrl?: string;
    source: BrowserExtensionRecord['source'];
    storeId?: string;
    storeUrl?: string;
  }): Promise<BrowserExtensionInfo> {
    const {extensionId, version, installPath, parsedManifest, iconUrl, source, storeId, storeUrl} = params;
    const storage = classHolder.storageManager;
    const existing = storage.getBrowserExtension(extensionId);
    const allCount = storage.getBrowserExtensions().length;
    const now = Date.now();

    const record: BrowserExtensionRecord = {
      id: extensionId,
      name: parsedManifest.name,
      version,
      description: parsedManifest.description,
      source,
      storeId: storeId ?? existing?.storeId,
      storeUrl: storeUrl ?? existing?.storeUrl,
      installPath,
      enabled: existing?.enabled ?? true,
      pinned: existing?.pinned ?? true,
      toolbarOrder: existing?.toolbarOrder ?? allCount,
      allowFileAccess: existing?.allowFileAccess ?? false,
      allowInQuickWeb: existing?.allowInQuickWeb ?? true,
      siteAccessMode: existing?.siteAccessMode ?? 'all',
      allowedSites: existing?.allowedSites ?? [],
      grantedPermissions: existing?.grantedPermissions ?? [],
      autoUpdate: existing?.autoUpdate ?? (source === 'chrome-web-store' || source === 'edge-addons'),
      installedAt: existing?.installedAt ?? now,
      updatedAt: now,
    };

    this.manifestCache.set(extensionId, parsedManifest);
    this.iconCache.set(extensionId, iconUrl);
    this.updateStatusByExt.delete(extensionId);
    storage.upsertBrowserExtension(record);

    const settings = this.getSettings();
    if (settings.enabled && record.enabled) {
      this.emitInstallProgress({
        stage: 'loading',
        message: `Loading ${parsedManifest.name}...`,
        extensionId,
        progress: 90,
      });
      await this.loadRecordIntoSession(record, this.getBrowserSession());
      if (settings.enableInQuickWeb && record.allowInQuickWeb && this.isQuickWebIsolated()) {
        await this.syncIsolatedQuickWebSession();
      }
    }

    const hydrated = await this.hydrateRecord(record);
    await this.broadcastListChanged();
    this.broadcastActionStates();
    this.emitInstallProgress({
      stage: 'done',
      message: `Installed ${hydrated.name} v${hydrated.version}`,
      extensionId,
      progress: 100,
    });
    setTimeout(() => this.emitInstallProgress(null), 1500);
    return hydrated;
  }

  public async installFromStore(input: string, preferredSource?: ExtensionStoreSource): Promise<BrowserExtensionInfo> {
    const parsed = parseStoreInput(input, preferredSource);
    try {
      this.emitInstallProgress({
        stage: 'downloading',
        message: 'Downloading extension package...',
        extensionId: parsed.id,
        progress: 5,
      });

      const buffer = await downloadStoreCrx(parsed.id, parsed.source, p => {
        this.emitInstallProgress({
          stage: 'downloading',
          message: 'Downloading extension package...',
          extensionId: parsed.id,
          progress: p.percent !== undefined ? Math.round(p.percent * 0.7) : undefined,
        });
      });

      const installed = await installFromArchiveBuffer(buffer, {
        extensionsRootDir: this.getExtensionsRootDir(),
        expectedId: parsed.id,
        source: parsed.source,
        storeUrl: parsed.storeUrl,
        locale: this.getLocale(),
        onProgress: progress => this.emitInstallProgress(progress),
      });

      return await this.finalizeInstall({
        ...installed,
        storeId: parsed.id,
        storeUrl: parsed.storeUrl,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.emitInstallProgress({stage: 'error', message, extensionId: parsed.id});
      setTimeout(() => this.emitInstallProgress(null), 3000);
      throw error;
    }
  }

  public async installFromFile(filePath: string): Promise<BrowserExtensionInfo> {
    try {
      const installed = await installFromFilePath(filePath, this.getExtensionsRootDir(), {
        locale: this.getLocale(),
        onProgress: progress => this.emitInstallProgress(progress),
      });
      return await this.finalizeInstall(installed);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.emitInstallProgress({stage: 'error', message});
      setTimeout(() => this.emitInstallProgress(null), 3000);
      throw error;
    }
  }

  public async installUnpacked(dirPath: string): Promise<BrowserExtensionInfo> {
    try {
      this.emitInstallProgress({stage: 'loading', message: 'Validating unpacked extension...', progress: 25});
      const validated = await validateUnpackedDirectory(dirPath, this.getLocale());

      let authoritativeId = validated.extensionId;
      const settings = this.getSettings();
      const ses = this.getBrowserSession();

      // Load first when enabled so we capture Chromium's exact assigned ID for unpacked directories without manifest.key
      if (settings.enabled) {
        const loaded = await ses.extensions.loadExtension(validated.installPath, {allowFileAccess: false});
        authoritativeId = loaded.id;
      }

      return await this.finalizeInstall({
        extensionId: authoritativeId,
        version: validated.version,
        installPath: validated.installPath,
        parsedManifest: validated.parsedManifest,
        iconUrl: validated.iconUrl,
        source: 'unpacked',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.emitInstallProgress({stage: 'error', message});
      setTimeout(() => this.emitInstallProgress(null), 3000);
      throw error;
    }
  }

  public async uninstall(id: string): Promise<boolean> {
    const storage = classHolder.storageManager;
    const record = storage.getBrowserExtension(id);
    if (!record) return false;

    if (this.popupManager.getOpenExtensionId() === id) {
      this.popupManager.close();
    }

    for (const ses of [this.getBrowserSession(), this.getQuickWebIsolatedSession()]) {
      if (ses.extensions.getExtension(id)) {
        ses.extensions.removeExtension(id);
      }
    }

    this.apiBridge.clearExtensionState(id, {clearPersistedMenus: true});
    this.manifestCache.delete(id);
    this.iconCache.delete(id);
    this.loadErrors.delete(id);
    this.errorsByExt.delete(id);
    this.swStatusByExt.delete(id);
    this.updateStatusByExt.delete(id);
    storage.removeBrowserExtension(id);

    // Delete managed files inside BrowserExtensions/, NEVER touching user's unpacked source folder
    if (record.source !== 'unpacked') {
      const rootDir = path.resolve(this.getExtensionsRootDir());
      const resolvedInstall = path.resolve(record.installPath);
      const extFolder = path.dirname(resolvedInstall);
      const rel = path.relative(rootDir, extFolder);
      if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
        await fs.promises.rm(extFolder, {recursive: true, force: true}).catch(() => {});
      }
    }

    await this.broadcastListChanged();
    this.broadcastActionStates();
    return true;
  }

  public async setEnabled(id: string, enabled: boolean): Promise<BrowserExtensionInfo | null> {
    const updated = classHolder.storageManager.updateBrowserExtension(id, {enabled});
    if (!updated) return null;

    const settings = this.getSettings();
    const browserSession = this.getBrowserSession();

    if (enabled && settings.enabled) {
      await this.loadRecordIntoSession(updated, browserSession);
    } else {
      if (this.popupManager.getOpenExtensionId() === id) {
        this.popupManager.close();
      }
      this.apiBridge.disconnectNativePorts(id);
      if (browserSession.extensions.getExtension(id)) {
        browserSession.extensions.removeExtension(id);
      }
    }

    await this.syncIsolatedQuickWebSession();
    const info = await this.hydrateRecord(updated);
    await this.broadcastListChanged();
    this.broadcastActionStates();
    return info;
  }

  public async setPinned(id: string, pinned: boolean): Promise<BrowserExtensionInfo | null> {
    const updated = classHolder.storageManager.updateBrowserExtension(id, {pinned});
    if (!updated) return null;
    const info = await this.hydrateRecord(updated);
    await this.broadcastListChanged();
    return info;
  }

  public async reorderToolbar(orderedIds: string[]): Promise<BrowserExtensionInfo[]> {
    classHolder.storageManager.reorderBrowserExtensions(orderedIds);
    return this.broadcastListChanged();
  }

  public async updateConfig(id: string, patch: BrowserExtensionUpdateConfig): Promise<BrowserExtensionInfo | null> {
    const prev = classHolder.storageManager.getBrowserExtension(id);
    if (!prev) return null;

    const updated = classHolder.storageManager.updateBrowserExtension(id, patch);
    if (!updated) return null;

    const settings = this.getSettings();
    // Electron requires unloading & reloading with explicit {allowFileAccess} to toggle file:// access
    if (
      patch.allowFileAccess !== undefined &&
      patch.allowFileAccess !== prev.allowFileAccess &&
      settings.enabled &&
      updated.enabled
    ) {
      await this.loadRecordIntoSession(updated, this.getBrowserSession());
    }

    if (patch.allowInQuickWeb !== undefined) {
      await this.syncIsolatedQuickWebSession();
    }

    const info = await this.hydrateRecord(updated);
    await this.broadcastListChanged();
    this.broadcastActionStates();
    return info;
  }

  public async reload(id: string): Promise<BrowserExtensionInfo | null> {
    const record = classHolder.storageManager.getBrowserExtension(id);
    if (!record) return null;

    if (this.popupManager.getOpenExtensionId() === id) {
      this.popupManager.close();
    }

    const settings = this.getSettings();
    if (settings.enabled && record.enabled) {
      await this.loadRecordIntoSession(record, this.getBrowserSession());
      if (settings.enableInQuickWeb && record.allowInQuickWeb && this.isQuickWebIsolated()) {
        await this.loadRecordIntoSession(record, this.getQuickWebIsolatedSession());
      }
    } else {
      await this.cacheManifestAndIcon(record);
    }

    const manifest = this.manifestCache.get(id);
    if (manifest) {
      classHolder.storageManager.updateBrowserExtension(id, {
        name: manifest.name,
        version: manifest.version,
        description: manifest.description,
      });
    }

    const latest = classHolder.storageManager.getBrowserExtension(id) ?? record;
    const info = await this.hydrateRecord(latest);
    await this.broadcastListChanged();
    this.broadcastActionStates();
    return info;
  }

  public async checkUpdates(): Promise<BrowserExtensionInfo[]> {
    const records = classHolder.storageManager.getBrowserExtensions();
    await Promise.all(
      records.map(async record => {
        if (record.source !== 'chrome-web-store' && record.source !== 'edge-addons') return;
        try {
          const storeId = record.storeId || record.id;
          const res = await checkStoreUpdate(storeId, record.version, record.source);
          this.updateStatusByExt.set(record.id, res);
        } catch {
          // Ignore transient network errors per extension
        }
      }),
    );

    return this.broadcastListChanged();
  }

  public async updateExtension(id: string): Promise<BrowserExtensionInfo | null> {
    const record = classHolder.storageManager.getBrowserExtension(id);
    if (!record || (record.source !== 'chrome-web-store' && record.source !== 'edge-addons')) {
      return null;
    }

    const storeId = record.storeId || record.id;
    const oldInstallPath = record.installPath;

    const buffer = await downloadStoreCrx(storeId, record.source, p => {
      this.emitInstallProgress({
        stage: 'downloading',
        message: `Updating ${record.name}...`,
        extensionId: id,
        progress: p.percent !== undefined ? Math.round(p.percent * 0.7) : undefined,
      });
    });

    const installed = await installFromArchiveBuffer(buffer, {
      extensionsRootDir: this.getExtensionsRootDir(),
      expectedId: storeId,
      source: record.source,
      storeUrl: record.storeUrl,
      locale: this.getLocale(),
      onProgress: progress => this.emitInstallProgress(progress),
    });

    const result = await this.finalizeInstall({
      ...installed,
      storeId,
      storeUrl: record.storeUrl,
    });

    // Clean up old version directory if it is distinct and inside BrowserExtensions/
    if (path.resolve(oldInstallPath) !== path.resolve(installed.installPath)) {
      const rootDir = path.resolve(this.getExtensionsRootDir());
      const rel = path.relative(rootDir, path.resolve(oldInstallPath));
      if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
        await fs.promises.rm(oldInstallPath, {recursive: true, force: true}).catch(() => {});
      }
    }

    return result;
  }

  private async updateAllAutoUpdatableExtensions(): Promise<void> {
    await this.checkUpdates();
    const records = classHolder.storageManager.getBrowserExtensions();
    for (const record of records) {
      const status = this.updateStatusByExt.get(record.id);
      if (status?.updateAvailable && record.autoUpdate) {
        try {
          await this.updateExtension(record.id);
        } catch (error) {
          console.warn(`[BrowserExtensionManager] Auto-update failed for ${record.id}:`, error);
        }
      }
    }
  }

  public async updateAllExtensions(): Promise<BrowserExtensionInfo[]> {
    await this.checkUpdates();
    const records = classHolder.storageManager.getBrowserExtensions();
    for (const record of records) {
      const status = this.updateStatusByExt.get(record.id);
      if (status?.updateAvailable) {
        try {
          await this.updateExtension(record.id);
        } catch (error) {
          console.warn(`[BrowserExtensionManager] Update failed for ${record.id}:`, error);
        }
      }
    }
    return this.broadcastListChanged();
  }

  private focusMainWindow(): void {
    const mainWin = classHolder.appManager?.getMainWindow();
    if (mainWin && !mainWin.isDestroyed()) {
      if (mainWin.isMinimized()) mainWin.restore();
      mainWin.show();
      mainWin.focus();
    }
  }

  public async openOptionsPage(id: string): Promise<boolean> {
    const info = await this.getOne(id);
    if (!info?.optionsUrl) return false;
    this.focusMainWindow();
    applicationIpc.send.onNewTab(info.optionsUrl, false);
    return true;
  }

  public async openExtensionPage(id: string, relativePath: string): Promise<boolean> {
    const record = classHolder.storageManager.getBrowserExtension(id);
    if (!record) return false;
    const cleaned = relativePath.trim().replace(/^\/+/, '');
    if (!cleaned || !resolveSafeExtensionPath(record.installPath, cleaned)) {
      return false;
    }
    const url = `chrome-extension://${id}/${cleaned}`;
    this.focusMainWindow();
    applicationIpc.send.onNewTab(url, false);
    return true;
  }

  private resolveTargetWindow(sourceWindow?: 'main' | 'quickweb'): BrowserWindow | undefined {
    if (sourceWindow === 'quickweb') {
      const qwWin = classHolder.quickWindowManager?.getWindow();
      if (qwWin && !qwWin.isDestroyed()) return qwWin;
    }
    const mainWin = classHolder.appManager?.getMainWindow();
    return mainWin && !mainWin.isDestroyed() ? mainWin : undefined;
  }

  private resolveSessionForWindow(sourceWindow?: 'main' | 'quickweb'): Session {
    if (sourceWindow === 'quickweb' && this.isQuickWebIsolated()) {
      return this.getQuickWebIsolatedSession();
    }
    return this.getBrowserSession();
  }

  public async openPopup(
    id: string,
    anchor: ExtensionPopupAnchor,
    sourceWindow: 'main' | 'quickweb' = 'main',
  ): Promise<boolean> {
    const activeWcId = this.apiBridge.getActiveWebContentsId(undefined, sourceWindow);
    const actionState = this.apiBridge.getActionStateForExtension(id, activeWcId);
    if (!actionState?.popupUrl) return false;

    const targetWindow = this.resolveTargetWindow(sourceWindow);
    if (!targetWindow) return false;

    return this.popupManager.open({
      extensionId: id,
      popupUrl: actionState.popupUrl,
      anchor,
      parentWindow: targetWindow,
      session: this.resolveSessionForWindow(sourceWindow),
      onConsoleError: (level, message, source, line) => this.recordError(id, level, message, source, line),
    });
  }

  private async openPopupFromExtensionApi(id: string, windowId?: number): Promise<boolean> {
    const targetWindow =
      (typeof windowId === 'number' ? BrowserWindow.fromId(windowId) : null) ?? classHolder.appManager?.getMainWindow();
    if (!targetWindow || targetWindow.isDestroyed()) return false;
    const [width] = targetWindow.getContentSize();
    return this.openPopup(id, {x: Math.max(20, width - 80), y: 40, width: 32, height: 32}, 'main');
  }

  public closePopup(): void {
    this.popupManager.close();
  }

  public async triggerAction(
    id: string,
    anchor: ExtensionPopupAnchor,
    sourceWindow: 'main' | 'quickweb' = 'main',
  ): Promise<void> {
    const activeWcId = this.apiBridge.getActiveWebContentsId(undefined, sourceWindow);
    const actionState = this.apiBridge.getActionStateForExtension(id, activeWcId);
    if (!actionState || !actionState.enabled) return;

    const sidePanel = this.apiBridge.getSidePanelState(id, activeWcId);
    if (sidePanel.openOnClick && sidePanel.path) {
      await this.openExtensionPage(id, sidePanel.path);
      return;
    }

    if (actionState.hasPopup && actionState.popupUrl) {
      await this.openPopup(id, anchor, sourceWindow);
      return;
    }

    const activeTab = this.apiBridge.getActiveTabObject(sourceWindow);
    const manifest = this.manifestCache.get(id);
    if (manifest?.manifestVersion === 3) {
      this.apiBridge.emitEvent(id, 'action.onClicked', activeTab);
    } else if (manifest?.raw.page_action && !manifest?.raw.browser_action) {
      this.apiBridge.emitEvent(id, 'pageAction.onClicked', activeTab);
    } else {
      this.apiBridge.emitEvent(id, 'browserAction.onClicked', activeTab);
    }
  }

  private async triggerActionWithoutAnchor(id: string): Promise<void> {
    const mainWin = classHolder.appManager?.getMainWindow();
    const width = mainWin && !mainWin.isDestroyed() ? mainWin.getContentSize()[0] : 1200;
    await this.triggerAction(id, {x: Math.max(20, width - 80), y: 40, width: 32, height: 32}, 'main');
  }

  public getActionStates(browserId?: string): BrowserExtensionActionState[] {
    if (!this.getSettings().enabled) return [];
    const activeWcId = this.apiBridge.getActiveWebContentsId(browserId);
    const ses = this.getBrowserSession();
    const records = classHolder.storageManager.getBrowserExtensions();
    const states: BrowserExtensionActionState[] = [];

    for (const record of records) {
      if (!record.enabled || !ses.extensions.getExtension(record.id)) continue;
      const state = this.apiBridge.getActionStateForExtension(record.id, activeWcId);
      if (state) states.push(state);
    }
    return states;
  }

  public async inspectBackground(id: string): Promise<boolean> {
    const ses = this.getBrowserSession();
    const ext = ses.extensions.getExtension(id);
    if (!ext) return false;

    const manifest = this.manifestCache.get(id);

    // 1. MV2 background page: open DevTools directly on the backgroundPage WebContents
    const bgPage = webContents
      .getAllWebContents()
      .find(wc => !wc.isDestroyed() && wc.getType() === 'backgroundPage' && wc.getURL().startsWith(ext.url));
    if (bgPage) {
      bgPage.openDevTools({mode: 'detach'});
      return true;
    }

    // 2. MV3 Service Worker: wake SW first
    if (manifest?.hasServiceWorker) {
      await ses.serviceWorkers.startWorkerForScope(ext.url).catch(() => {});

      // In dev mode (remote-debugging-port=9333), locate the exact service_worker target via CDP /json
      if (isDev()) {
        try {
          const res = await fetch('http://127.0.0.1:9333/json', {signal: AbortSignal.timeout(2000)});
          if (res.ok) {
            const targets = (await res.json()) as Array<{
              type?: string;
              url?: string;
              devtoolsFrontendUrl?: string;
            }>;
            const swTarget = targets.find(t => t.type === 'service_worker' && t.url?.startsWith(ext.url));
            if (swTarget?.devtoolsFrontendUrl) {
              const inspectorWin = new BrowserWindow({
                width: 980,
                height: 680,
                title: `DevTools — ${ext.name} (Service Worker)`,
                autoHideMenuBar: true,
              });
              const frontendUrl = swTarget.devtoolsFrontendUrl.startsWith('http')
                ? swTarget.devtoolsFrontendUrl
                : `http://127.0.0.1:9333${swTarget.devtoolsFrontendUrl}`;
              await inspectorWin.loadURL(frontendUrl);
              return true;
            }
          }
        } catch {
          // Fall through to helper DevTools window
        }
      }

      // Production fallback: Electron's inspectServiceWorker() grabs the first global SW,
      // so if only this SW is running use it directly; otherwise open an extension context DevTools
      // where Application -> Service Workers & Storage expose this extension's exact SW.
      const runningCount = Object.keys(ses.serviceWorkers.getAllRunning()).length;
      const helperUrl =
        (manifest.optionsPath && `chrome-extension://${id}/${manifest.optionsPath}`) ||
        (manifest.popupPath && `chrome-extension://${id}/${manifest.popupPath}`) ||
        `${ext.url}manifest.json`;

      const helperWin = new BrowserWindow({
        width: 520,
        height: 400,
        title: `${ext.name} — Inspector`,
        autoHideMenuBar: true,
        webPreferences: {
          session: ses,
          sandbox: true,
          contextIsolation: true,
        },
      });
      await helperWin.loadURL(helperUrl).catch(() => {});
      if (runningCount <= 1) {
        helperWin.webContents.inspectServiceWorker();
      } else {
        helperWin.webContents.openDevTools({mode: 'detach'});
      }
      return true;
    }

    return false;
  }

  public async inspectPopup(
    id: string,
    anchor: ExtensionPopupAnchor,
    sourceWindow: 'main' | 'quickweb' = 'main',
  ): Promise<boolean> {
    const activeWcId = this.apiBridge.getActiveWebContentsId(undefined, sourceWindow);
    const actionState = this.apiBridge.getActionStateForExtension(id, activeWcId);
    if (!actionState?.popupUrl) return false;

    const targetWindow = this.resolveTargetWindow(sourceWindow);
    if (!targetWindow) return false;

    return this.popupManager.inspectPopup({
      extensionId: id,
      popupUrl: actionState.popupUrl,
      anchor,
      parentWindow: targetWindow,
      session: this.resolveSessionForWindow(sourceWindow),
      onConsoleError: (level, message, source, line) => this.recordError(id, level, message, source, line),
    });
  }

  public async wakeServiceWorker(id: string): Promise<boolean> {
    const ses = this.getBrowserSession();
    const ext = ses.extensions.getExtension(id);
    if (!ext) return false;
    try {
      await ses.serviceWorkers.startWorkerForScope(ext.url);
      this.swStatusByExt.set(id, 'running');
      await this.broadcastListChanged();
      return true;
    } catch {
      return false;
    }
  }

  public getErrors(id: string): BrowserExtensionError[] {
    return [...(this.errorsByExt.get(id) ?? [])];
  }

  public clearErrors(id: string): void {
    this.errorsByExt.delete(id);
    void this.broadcastListChanged();
  }

  public async getStorage(id: string): Promise<BrowserExtensionStorageSnapshot> {
    const ses = this.getBrowserSession();
    if (!ses.extensions.getExtension(id)) {
      return {local: {}, sync: {}, session: {}};
    }
    return this.apiBridge.inspectExtensionStorage(ses, id);
  }

  public async clearStorage(id: string, area: 'local' | 'sync' | 'session' | 'all' = 'all'): Promise<void> {
    const ses = this.getBrowserSession();
    if (!ses.extensions.getExtension(id)) return;
    await this.apiBridge.clearExtensionStorage(ses, id, area);
  }

  public async pickUnpackedFolder(): Promise<string | null> {
    const mainWin = classHolder.appManager?.getMainWindow();
    const result = mainWin
      ? await dialog.showOpenDialog(mainWin, {properties: ['openDirectory']})
      : await dialog.showOpenDialog({properties: ['openDirectory']});
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  }

  public async pickExtensionFile(): Promise<string | null> {
    const mainWin = classHolder.appManager?.getMainWindow();
    const options: Electron.OpenDialogOptions = {
      properties: ['openFile'],
      filters: [{name: 'Browser Extensions', extensions: ['crx', 'zip']}],
    };
    const result = mainWin ? await dialog.showOpenDialog(mainWin, options) : await dialog.showOpenDialog(options);
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  }

  public async openExtensionsFolder(): Promise<void> {
    const rootDir = this.getExtensionsRootDir();
    await fs.promises.mkdir(rootDir, {recursive: true}).catch(() => {});
    await shell.openPath(rootDir);
  }

  public async openInstallFolder(id: string): Promise<void> {
    const record = classHolder.storageManager.getBrowserExtension(id);
    if (!record) return;
    await shell.openPath(record.installPath);
  }

  public async triggerCommand(id: string, commandName: string): Promise<boolean> {
    return this.apiBridge.triggerCommand(id, commandName);
  }
}
