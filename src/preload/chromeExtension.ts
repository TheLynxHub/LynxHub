import {contextBridge, ipcRenderer} from 'electron';

const EXT_INVOKE_CHANNEL = 'lynx-ext:invoke';
const EXT_SUBSCRIBE_CHANNEL = 'lynx-ext:subscribe';
const EXT_UNSUBSCRIBE_CHANNEL = 'lynx-ext:unsubscribe';
const EXT_EVENT_CHANNEL = 'lynx-ext:event';
const EXT_STORAGE_REQ_CHANNEL = 'lynx-ext:storage-req';
const EXT_STORAGE_RES_CHANNEL = 'lynx-ext:storage-res';
const BRIDGE_KEY = '__lynxExtBridge__';

interface BridgeApi {
  invoke: (method: string, args: unknown[]) => Promise<unknown>;
  subscribe: (eventName: string) => void;
  unsubscribe: (eventName: string) => void;
  setEventDispatcher: (handler: (eventName: string, args: unknown[]) => void) => void;
  onStorageRequest: (handler: (req: StorageInspectRequest) => void) => void;
  sendStorageResponse: (res: StorageInspectResponse) => void;
}

interface StorageInspectRequest {
  requestId: string;
  op: 'get' | 'clear';
  area?: 'local' | 'sync' | 'session' | 'all';
}

interface StorageInspectResponse {
  requestId: string;
  ok: boolean;
  data?: {
    local: Record<string, unknown>;
    sync: Record<string, unknown>;
    session: Record<string, unknown>;
  };
  error?: string;
}

function isChromeExtensionContext(): boolean {
  if (process.type === 'service-worker') {
    const scope = (globalThis as {registration?: {scope?: string}}).registration?.scope;
    const href = (globalThis as {location?: {href?: string}}).location?.href;
    const url = scope || href || '';
    return !url || url.startsWith('chrome-extension://');
  }

  try {
    return typeof location !== 'undefined' && location.href.startsWith('chrome-extension://');
  } catch {
    return false;
  }
}

function createBridge(): BridgeApi {
  let eventDispatcher: ((eventName: string, args: unknown[]) => void) | null = null;
  let storageReqHandler: ((req: StorageInspectRequest) => void) | null = null;

  ipcRenderer.on(EXT_EVENT_CHANNEL, (_event, eventName: string, ...args: unknown[]) => {
    if (!eventDispatcher) return;
    try {
      eventDispatcher(eventName, args);
    } catch (error) {
      console.error(`[LynxExt] Error dispatching ${eventName}:`, error);
    }
  });

  ipcRenderer.on(EXT_STORAGE_REQ_CHANNEL, (_event, req: StorageInspectRequest) => {
    if (storageReqHandler) {
      storageReqHandler(req);
    } else {
      ipcRenderer.send(EXT_STORAGE_RES_CHANNEL, {
        requestId: req.requestId,
        ok: false,
        error: 'Storage inspector handler not ready',
      });
    }
  });

  return {
    invoke: (method: string, args: unknown[]) => ipcRenderer.invoke(EXT_INVOKE_CHANNEL, method, ...args),
    subscribe: (eventName: string) => {
      ipcRenderer.send(EXT_SUBSCRIBE_CHANNEL, eventName);
    },
    unsubscribe: (eventName: string) => {
      ipcRenderer.send(EXT_UNSUBSCRIBE_CHANNEL, eventName);
    },
    setEventDispatcher: (handler: (eventName: string, args: unknown[]) => void) => {
      eventDispatcher = handler;
    },
    onStorageRequest: (handler: (req: StorageInspectRequest) => void) => {
      storageReqHandler = handler;
    },
    sendStorageResponse: (res: StorageInspectResponse) => {
      ipcRenderer.send(EXT_STORAGE_RES_CHANNEL, res);
    },
  };
}

/**
 * Executed in the main world of chrome-extension:// frames and MV3 service workers.
 * Self-contained (no outer closures) so contextBridge.executeInMainWorld can serialize it cleanly.
 */
function patchMainWorldChromeApi(): void {
  const g = globalThis as Record<string, any>;
  const rawBridge = g.__lynxExtBridge__ as BridgeApi | undefined;
  if (!rawBridge) return;
  const extBridge: BridgeApi = rawBridge;

  try {
    delete g.__lynxExtBridge__;
  } catch {
    // Ignore if non-configurable
  }

  if (g.__lynxExtPatched__) return;
  Object.defineProperty(g, '__lynxExtPatched__', {value: true, enumerable: false, configurable: false});

  // Track listeners in the main world so removeListener matches exact function identity across contextBridge
  const mainWorldListeners = new Map<string, Set<(...args: any[]) => void>>();
  extBridge.setEventDispatcher((eventName: string, args: unknown[]) => {
    const set = mainWorldListeners.get(eventName);
    if (!set || set.size === 0) return;
    for (const listener of Array.from(set)) {
      try {
        listener(...args);
      } catch (error) {
        console.error(`[LynxExt] Error in ${eventName} listener:`, error);
      }
    }
  });

  const chromeObj: Record<string, any> = g.chrome ?? (g.chrome = {});
  const runtimeObj: Record<string, any> = chromeObj.runtime ?? (chromeObj.runtime = {});
  const manifest = typeof runtimeObj.getManifest === 'function' ? runtimeObj.getManifest() || {} : {};
  const manifestVersion: number = manifest.manifest_version ?? 3;

  let bridgedLastError: {message: string} | undefined;
  const nativeLastErrorDesc = Object.getOwnPropertyDescriptor(runtimeObj, 'lastError');

  // Preserve native runtime.lastError getter while allowing bridged callback errors to surface
  if (!nativeLastErrorDesc || nativeLastErrorDesc.configurable) {
    try {
      Object.defineProperty(runtimeObj, 'lastError', {
        enumerable: true,
        configurable: true,
        get() {
          if (bridgedLastError) return bridgedLastError;
          if (nativeLastErrorDesc?.get) return nativeLastErrorDesc.get.call(runtimeObj);
          return nativeLastErrorDesc?.value;
        },
      });
    } catch {
      // Keep native descriptor if non-redefinable
    }
  }

  const runWithLastError = (callback: (...args: any[]) => void, errorMessage: string | undefined, args: any[]) => {
    const prev = bridgedLastError;
    bridgedLastError = errorMessage ? {message: errorMessage} : undefined;
    try {
      callback(...args);
    } finally {
      bridgedLastError = prev;
    }
  };

  const callBridge = (method: string, rawArgs: any[], transformArgs?: (args: any[]) => Promise<any[]> | any[]): any => {
    const args = Array.from(rawArgs);
    const maybeCallback = args.length > 0 && typeof args[args.length - 1] === 'function' ? args.pop() : undefined;

    const execute = async () => {
      const prepared = transformArgs ? await transformArgs(args) : args;
      return extBridge.invoke(method, prepared);
    };

    if (maybeCallback) {
      execute().then(
        result => {
          if (result === undefined) {
            runWithLastError(maybeCallback, undefined, []);
          } else {
            runWithLastError(maybeCallback, undefined, [result]);
          }
        },
        err => {
          const message = err instanceof Error ? err.message : String(err);
          runWithLastError(maybeCallback, message, [undefined]);
        },
      );
      return undefined;
    }

    return execute();
  };

  const makeMethod =
    (method: string, transformArgs?: (args: any[]) => Promise<any[]> | any[]) =>
    (...args: any[]) =>
      callBridge(method, args, transformArgs);

  class ChromeEvent {
    private readonly eventName: string;
    private readonly localListeners = new Set<(...args: any[]) => void>();

    constructor(eventName: string) {
      this.eventName = eventName;
    }

    addListener(callback: (...args: any[]) => void): void {
      if (typeof callback !== 'function' || this.localListeners.has(callback)) return;
      this.localListeners.add(callback);
      let set = mainWorldListeners.get(this.eventName);
      if (!set) {
        set = new Set();
        mainWorldListeners.set(this.eventName, set);
      }
      const wasEmpty = set.size === 0;
      set.add(callback);
      if (wasEmpty) {
        extBridge.subscribe(this.eventName);
      }
    }

    removeListener(callback: (...args: any[]) => void): void {
      if (!this.localListeners.has(callback)) return;
      this.localListeners.delete(callback);
      const set = mainWorldListeners.get(this.eventName);
      if (set) {
        set.delete(callback);
        if (set.size === 0) {
          mainWorldListeners.delete(this.eventName);
          extBridge.unsubscribe(this.eventName);
        }
      }
    }

    hasListener(callback: (...args: any[]) => void): boolean {
      return this.localListeners.has(callback);
    }

    hasListeners(): boolean {
      return this.localListeners.size > 0;
    }

    addRules(_rules: any[], callback?: (rules: any[]) => void): void {
      callback?.([]);
    }

    removeRules(_ruleIdentifiers?: string[], callback?: () => void): void {
      callback?.();
    }

    getRules(_ruleIdentifiers?: string[], callback?: (rules: any[]) => void): void {
      callback?.([]);
    }
  }

  const bytesToBase64 = (bytes: Uint8Array): string => {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  };

  const isImageDataLike = (val: any): val is {width: number; height: number; data: Uint8ClampedArray} =>
    Boolean(
      val && typeof val === 'object' && typeof val.width === 'number' && typeof val.height === 'number' && val.data,
    );

  const imageDataToDataUrl = async (img: {width: number; height: number; data: Uint8ClampedArray}): Promise<string> => {
    if (typeof OffscreenCanvas !== 'undefined') {
      const canvas = new OffscreenCanvas(img.width, img.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const imageData =
          typeof ImageData !== 'undefined' && img instanceof ImageData
            ? img
            : new ImageData(new Uint8ClampedArray(img.data), img.width, img.height);
        ctx.putImageData(imageData, 0, 0);
        const blob = await canvas.convertToBlob({type: 'image/png'});
        const buf = new Uint8Array(await blob.arrayBuffer());
        return `data:image/png;base64,${bytesToBase64(buf)}`;
      }
    }

    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const imageData =
          typeof ImageData !== 'undefined' && img instanceof ImageData
            ? img
            : new ImageData(new Uint8ClampedArray(img.data), img.width, img.height);
        ctx.putImageData(imageData, 0, 0);
        return canvas.toDataURL('image/png');
      }
    }

    return '';
  };

  const serializeSetIconDetails = async (args: any[]): Promise<any[]> => {
    const details = args[0];
    if (!details || typeof details !== 'object') return args;
    const copy: Record<string, any> = {...details};

    if (copy.imageData) {
      if (isImageDataLike(copy.imageData)) {
        copy.imageData = await imageDataToDataUrl(copy.imageData);
      } else if (typeof copy.imageData === 'object') {
        const converted: Record<string, string> = {};
        for (const [size, val] of Object.entries(copy.imageData)) {
          if (isImageDataLike(val)) {
            const url = await imageDataToDataUrl(val);
            if (url) converted[size] = url;
          } else if (typeof val === 'string') {
            converted[size] = val;
          }
        }
        copy.imageData = converted;
      }
    }

    return [copy, ...args.slice(1)];
  };

  const defineNamespace = (name: string, value: Record<string, any>) => {
    try {
      Object.defineProperty(chromeObj, name, {
        value,
        enumerable: true,
        configurable: true,
        writable: true,
      });
    } catch {
      chromeObj[name] = value;
    }
  };

  // --- chrome.runtime.openOptionsPage (preserving native chrome.runtime intact) ---
  try {
    Object.defineProperty(runtimeObj, 'openOptionsPage', {
      value: makeMethod('runtime.openOptionsPage'),
      enumerable: true,
      configurable: true,
      writable: true,
    });
  } catch {
    runtimeObj.openOptionsPage = makeMethod('runtime.openOptionsPage');
  }

  // --- chrome.extension (preserve native properties + add isAllowedFileSchemeAccess / isAllowedIncognitoAccess) ---
  const patchExtensionNamespace = () => {
    const nativeExt = chromeObj.extension && typeof chromeObj.extension === 'object' ? chromeObj.extension : undefined;
    const extras: Record<string, any> = {
      isAllowedFileSchemeAccess: makeMethod('extension.isAllowedFileSchemeAccess'),
      isAllowedIncognitoAccess: makeMethod('extension.isAllowedIncognitoAccess'),
    };
    if (!nativeExt || typeof nativeExt.inIncognitoContext === 'undefined') {
      extras.inIncognitoContext = false;
    }
    if (!nativeExt || typeof nativeExt.getViews !== 'function') {
      extras.getViews = () => [];
    }

    if (nativeExt) {
      let allDefined = true;
      for (const [key, value] of Object.entries(extras)) {
        try {
          Object.defineProperty(nativeExt, key, {value, enumerable: true, configurable: true, writable: true});
        } catch {
          allDefined = false;
          break;
        }
      }
      if (allDefined) return;

      // Fallback if native chrome.extension object is non-extensible: clone descriptors onto a fresh wrapper
      const wrapped: Record<string, any> = {};
      for (const key of Object.keys(nativeExt)) {
        const desc = Object.getOwnPropertyDescriptor(nativeExt, key);
        if (desc) {
          Object.defineProperty(wrapped, key, desc);
        }
      }
      for (const [key, value] of Object.entries(extras)) {
        Object.defineProperty(wrapped, key, {value, enumerable: true, configurable: true, writable: true});
      }
      defineNamespace('extension', wrapped);
      return;
    }

    defineNamespace('extension', extras);
  };
  patchExtensionNamespace();

  // --- chrome.action / chrome.browserAction / chrome.pageAction ---
  const createActionApi = (namespace: 'action' | 'browserAction' | 'pageAction') => {
    const api: Record<string, any> = {
      setTitle: makeMethod('action.setTitle'),
      getTitle: makeMethod('action.getTitle'),
      setIcon: makeMethod('action.setIcon', serializeSetIconDetails),
      setPopup: makeMethod('action.setPopup'),
      getPopup: makeMethod('action.getPopup'),
      setBadgeText: makeMethod('action.setBadgeText'),
      getBadgeText: makeMethod('action.getBadgeText'),
      setBadgeBackgroundColor: makeMethod('action.setBadgeBackgroundColor'),
      getBadgeBackgroundColor: makeMethod('action.getBadgeBackgroundColor'),
      setBadgeTextColor: makeMethod('action.setBadgeTextColor'),
      getBadgeTextColor: makeMethod('action.getBadgeTextColor'),
      enable: makeMethod('action.enable'),
      disable: makeMethod('action.disable'),
      isEnabled: makeMethod('action.isEnabled'),
      openPopup: makeMethod('action.openPopup'),
      getUserSettings: makeMethod('action.getUserSettings'),
      onClicked: new ChromeEvent(`${namespace}.onClicked`),
    };

    if (namespace === 'pageAction') {
      api.show = (tabId: number, cb?: () => void) => (cb ? api.enable(tabId, cb) : api.enable(tabId));
      api.hide = (tabId: number, cb?: () => void) => (cb ? api.disable(tabId, cb) : api.disable(tabId));
    }

    return api;
  };

  // Always override Electron's stubbed chrome.action on MV3 (or when action key exists)
  if (manifestVersion === 3 || manifest.action) {
    defineNamespace('action', createActionApi('action'));
  }
  if (manifestVersion === 2 || manifest.browser_action) {
    defineNamespace('browserAction', createActionApi('browserAction'));
  }
  if (manifestVersion === 2 || manifest.page_action) {
    defineNamespace('pageAction', createActionApi('pageAction'));
  }

  // --- chrome.contextMenus ---
  let contextMenuCounter = 0;
  const legacyContextClickHandlers = new Map<string, (info: any, tab: any) => void>();
  const contextMenusOnClicked = new ChromeEvent('contextMenus.onClicked');

  contextMenusOnClicked.addListener((info: any, tab: any) => {
    const idKey = info?.menuItemId !== undefined ? String(info.menuItemId) : '';
    const legacyHandler = legacyContextClickHandlers.get(idKey);
    if (legacyHandler) {
      try {
        legacyHandler(info, tab);
      } catch (err) {
        console.error('[LynxExt] Error in contextMenus onclick callback:', err);
      }
    }
  });

  defineNamespace('contextMenus', {
    ACTION_MENU_TOP_LEVEL_LIMIT: 6,
    create(createProperties: Record<string, any>, callback?: () => void): string | number {
      const props = {...createProperties};
      const itemId = props.id !== undefined && props.id !== null ? props.id : `ctx_${++contextMenuCounter}`;
      props.id = String(itemId);

      if (typeof props.onclick === 'function') {
        legacyContextClickHandlers.set(props.id, props.onclick);
      }
      delete props.onclick;

      extBridge.invoke('contextMenus.create', [props]).then(
        () => {
          if (callback) runWithLastError(callback, undefined, []);
        },
        err => {
          const message = err instanceof Error ? err.message : String(err);
          if (callback) runWithLastError(callback, message, []);
        },
      );

      return itemId;
    },
    update(id: string | number, updateProperties: Record<string, any>, callback?: () => void) {
      const props = {...updateProperties};
      if (typeof props.onclick === 'function') {
        legacyContextClickHandlers.set(String(id), props.onclick);
      }
      delete props.onclick;
      return callBridge('contextMenus.update', callback ? [String(id), props, callback] : [String(id), props]);
    },
    remove(menuItemId: string | number, callback?: () => void) {
      legacyContextClickHandlers.delete(String(menuItemId));
      return callBridge('contextMenus.remove', callback ? [String(menuItemId), callback] : [String(menuItemId)]);
    },
    removeAll(callback?: () => void) {
      legacyContextClickHandlers.clear();
      return callBridge('contextMenus.removeAll', callback ? [callback] : []);
    },
    onClicked: contextMenusOnClicked,
  });

  // --- chrome.tabs (preserve native messaging/executeScript/reload/zoom, upgrade & add full tab API) ---
  const nativeTabs = chromeObj.tabs || {};
  const bridgedTabs: Record<string, any> = {
    ...nativeTabs,
    TAB_ID_NONE: -1,
    query: makeMethod('tabs.query'),
    get: makeMethod('tabs.get'),
    getCurrent: makeMethod('tabs.getCurrent'),
    create: makeMethod('tabs.create'),
    update: makeMethod('tabs.update'),
    remove: makeMethod('tabs.remove'),
    duplicate: makeMethod('tabs.duplicate'),
    goBack: makeMethod('tabs.goBack'),
    goForward: makeMethod('tabs.goForward'),
    captureVisibleTab: makeMethod('tabs.captureVisibleTab'),
    insertCSS: makeMethod('tabs.insertCSS'),
    removeCSS: makeMethod('tabs.removeCSS'),
    onCreated: new ChromeEvent('tabs.onCreated'),
    onUpdated: new ChromeEvent('tabs.onUpdated'),
    onRemoved: new ChromeEvent('tabs.onRemoved'),
    onActivated: new ChromeEvent('tabs.onActivated'),
    onZoomChange: new ChromeEvent('tabs.onZoomChange'),
  };

  if (typeof nativeTabs.sendMessage === 'function') {
    bridgedTabs.sendMessage = nativeTabs.sendMessage.bind(nativeTabs);
  }
  if (typeof nativeTabs.connect === 'function') {
    bridgedTabs.connect = nativeTabs.connect.bind(nativeTabs);
  }
  if (typeof nativeTabs.getZoom === 'function') {
    bridgedTabs.getZoom = nativeTabs.getZoom.bind(nativeTabs);
  }
  if (typeof nativeTabs.setZoom === 'function') {
    bridgedTabs.setZoom = nativeTabs.setZoom.bind(nativeTabs);
  }
  if (typeof nativeTabs.getZoomSettings === 'function') {
    bridgedTabs.getZoomSettings = nativeTabs.getZoomSettings.bind(nativeTabs);
  }
  if (typeof nativeTabs.setZoomSettings === 'function') {
    bridgedTabs.setZoomSettings = nativeTabs.setZoomSettings.bind(nativeTabs);
  }
  if (typeof nativeTabs.reload === 'function') {
    bridgedTabs.reload = (...args: any[]) => {
      if (typeof args[0] === 'number') {
        return nativeTabs.reload(...args);
      }
      return callBridge('tabs.reload', args);
    };
  } else {
    bridgedTabs.reload = makeMethod('tabs.reload');
  }
  if (typeof nativeTabs.executeScript === 'function') {
    bridgedTabs.executeScript = (...args: any[]) => {
      if (typeof args[0] === 'number') {
        return nativeTabs.executeScript(...args);
      }
      // MV2 allows omitting tabId to target the active tab
      const [details, cb] = args;
      const run = async () => {
        const tabs = (await extBridge.invoke('tabs.query', [{active: true, currentWindow: true}])) as Array<{
          id: number;
        }>;
        const activeId = tabs?.[0]?.id;
        if (typeof activeId !== 'number') {
          throw new Error('No active tab available for tabs.executeScript');
        }
        return new Promise((resolve, reject) => {
          nativeTabs.executeScript(activeId, details, (res: any) => {
            if (runtimeObj.lastError) {
              reject(new Error(runtimeObj.lastError.message));
            } else {
              resolve(res);
            }
          });
        });
      };
      if (typeof cb === 'function') {
        run().then(
          res => runWithLastError(cb, undefined, [res]),
          err => runWithLastError(cb, err instanceof Error ? err.message : String(err), [undefined]),
        );
        return undefined;
      }
      return run();
    };
  }

  defineNamespace('tabs', bridgedTabs);

  // --- chrome.windows ---
  defineNamespace('windows', {
    WINDOW_ID_NONE: -1,
    WINDOW_ID_CURRENT: -2,
    get: makeMethod('windows.get'),
    getCurrent: makeMethod('windows.getCurrent'),
    getLastFocused: makeMethod('windows.getLastFocused'),
    getAll: makeMethod('windows.getAll'),
    create: makeMethod('windows.create'),
    update: makeMethod('windows.update'),
    remove: makeMethod('windows.remove'),
    onCreated: new ChromeEvent('windows.onCreated'),
    onRemoved: new ChromeEvent('windows.onRemoved'),
    onFocusChanged: new ChromeEvent('windows.onFocusChanged'),
  });

  // --- chrome.webNavigation ---
  defineNamespace('webNavigation', {
    getFrame: makeMethod('webNavigation.getFrame'),
    getAllFrames: makeMethod('webNavigation.getAllFrames'),
    onBeforeNavigate: new ChromeEvent('webNavigation.onBeforeNavigate'),
    onCommitted: new ChromeEvent('webNavigation.onCommitted'),
    onDOMContentLoaded: new ChromeEvent('webNavigation.onDOMContentLoaded'),
    onCompleted: new ChromeEvent('webNavigation.onCompleted'),
    onErrorOccurred: new ChromeEvent('webNavigation.onErrorOccurred'),
    onHistoryStateUpdated: new ChromeEvent('webNavigation.onHistoryStateUpdated'),
  });

  // --- chrome.cookies ---
  defineNamespace('cookies', {
    get: makeMethod('cookies.get'),
    getAll: makeMethod('cookies.getAll'),
    set: makeMethod('cookies.set'),
    remove: makeMethod('cookies.remove'),
    getAllCookieStores: makeMethod('cookies.getAllCookieStores'),
    onChanged: new ChromeEvent('cookies.onChanged'),
  });

  // --- chrome.notifications ---
  defineNamespace('notifications', {
    create: makeMethod('notifications.create'),
    update: makeMethod('notifications.update'),
    clear: makeMethod('notifications.clear'),
    getAll: makeMethod('notifications.getAll'),
    getPermissionLevel: makeMethod('notifications.getPermissionLevel'),
    onClicked: new ChromeEvent('notifications.onClicked'),
    onClosed: new ChromeEvent('notifications.onClosed'),
    onButtonClicked: new ChromeEvent('notifications.onButtonClicked'),
  });

  // --- chrome.commands ---
  defineNamespace('commands', {
    getAll: makeMethod('commands.getAll'),
    onCommand: new ChromeEvent('commands.onCommand'),
  });

  // --- chrome.permissions ---
  defineNamespace('permissions', {
    getAll: makeMethod('permissions.getAll'),
    contains: makeMethod('permissions.contains'),
    request: makeMethod('permissions.request'),
    remove: makeMethod('permissions.remove'),
    onAdded: new ChromeEvent('permissions.onAdded'),
    onRemoved: new ChromeEvent('permissions.onRemoved'),
  });

  // --- chrome.sidePanel ---
  defineNamespace('sidePanel', {
    setOptions: makeMethod('sidePanel.setOptions'),
    getOptions: makeMethod('sidePanel.getOptions'),
    setPanelBehavior: makeMethod('sidePanel.setPanelBehavior'),
    getPanelBehavior: makeMethod('sidePanel.getPanelBehavior'),
    open: makeMethod('sidePanel.open'),
  });

  // --- Private Storage Inspector responder (reads/clears native chrome.storage areas on demand) ---
  const readStorageArea = (area: any): Promise<Record<string, unknown>> =>
    new Promise(resolve => {
      if (!area || typeof area.get !== 'function') {
        resolve({});
        return;
      }
      try {
        const maybePromise = area.get(null, (items: Record<string, unknown>) => {
          resolve(items && typeof items === 'object' ? items : {});
        });
        if (maybePromise && typeof maybePromise.then === 'function') {
          maybePromise.then(
            (items: Record<string, unknown>) => resolve(items && typeof items === 'object' ? items : {}),
            () => resolve({}),
          );
        }
      } catch {
        resolve({});
      }
    });

  const clearStorageArea = (area: any): Promise<void> =>
    new Promise(resolve => {
      if (!area || typeof area.clear !== 'function') {
        resolve();
        return;
      }
      try {
        const maybePromise = area.clear(() => resolve());
        if (maybePromise && typeof maybePromise.then === 'function') {
          maybePromise.then(
            () => resolve(),
            () => resolve(),
          );
        }
      } catch {
        resolve();
      }
    });

  extBridge.onStorageRequest(async req => {
    try {
      const storage = chromeObj.storage;
      if (!storage) {
        extBridge.sendStorageResponse({
          requestId: req.requestId,
          ok: true,
          data: {local: {}, sync: {}, session: {}},
        });
        return;
      }

      if (req.op === 'clear') {
        const target = req.area ?? 'all';
        const tasks: Promise<void>[] = [];
        if (target === 'all' || target === 'local') tasks.push(clearStorageArea(storage.local));
        if (target === 'all' || target === 'sync') tasks.push(clearStorageArea(storage.sync));
        if (target === 'all' || target === 'session') tasks.push(clearStorageArea(storage.session));
        await Promise.all(tasks);
        extBridge.sendStorageResponse({requestId: req.requestId, ok: true});
        return;
      }

      const [local, sync, session] = await Promise.all([
        readStorageArea(storage.local),
        readStorageArea(storage.sync),
        readStorageArea(storage.session),
      ]);
      extBridge.sendStorageResponse({
        requestId: req.requestId,
        ok: true,
        data: {local, sync, session},
      });
    } catch (error) {
      extBridge.sendStorageResponse({
        requestId: req.requestId,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });
}

if (isChromeExtensionContext()) {
  const bridge = createBridge();

  if (process.contextIsolated) {
    try {
      contextBridge.exposeInMainWorld(BRIDGE_KEY, bridge);
      contextBridge.executeInMainWorld({func: patchMainWorldChromeApi});
    } catch (error) {
      console.error('[LynxExt] Failed to inject Chrome extension preload bridge:', error);
    }
  } else {
    try {
      (globalThis as Record<string, any>)[BRIDGE_KEY] = bridge;
      patchMainWorldChromeApi();
    } catch (error) {
      console.error('[LynxExt] Failed to patch non-isolated Chrome extension context:', error);
    }
  }
}
