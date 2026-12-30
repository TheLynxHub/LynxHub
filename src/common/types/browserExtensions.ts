/**
 * Installation source for a Chrome or Microsoft Edge browser extension.
 */
export type BrowserExtensionSource = 'chrome-web-store' | 'edge-addons' | 'crx' | 'zip' | 'unpacked';

/**
 * Site access scope configured for a browser extension.
 */
export type BrowserExtensionSiteAccessMode = 'all' | 'on-click' | 'specific';

/**
 * Runtime status of an MV3 browser extension service worker.
 */
export type BrowserExtensionServiceWorkerStatus = 'running' | 'stopped' | 'starting' | 'stopping' | 'none';

/**
 * Captured runtime error, warning, or log message for a browser extension.
 */
export type BrowserExtensionError = {
  id: string;
  timestamp: number;
  level: 'error' | 'warning' | 'log';
  message: string;
  source?: string;
  line?: number;
};

/**
 * Keyboard command declared in an extension manifest.
 */
export type BrowserExtensionCommand = {
  name: string;
  description: string;
  shortcut: string;
};

/**
 * Persisted SQLite record for an installed browser extension.
 */
export type BrowserExtensionRecord = {
  id: string;
  name: string;
  version: string;
  description: string;
  source: BrowserExtensionSource;
  storeId?: string;
  storeUrl?: string;
  installPath: string;
  enabled: boolean;
  pinned: boolean;
  toolbarOrder: number;
  allowFileAccess: boolean;
  allowInQuickWeb: boolean;
  siteAccessMode: BrowserExtensionSiteAccessMode;
  allowedSites: string[];
  grantedPermissions: string[];
  autoUpdate: boolean;
  installedAt: number;
  updatedAt: number;
};

/**
 * Hydrated live state of a browser extension exposed to renderer UI.
 */
export type BrowserExtensionInfo = BrowserExtensionRecord & {
  author?: string;
  homepageUrl?: string;
  manifestVersion: 2 | 3;
  loaded: boolean;
  iconUrl?: string;
  optionsUrl?: string;
  hasOptionsPage: boolean;
  popupUrl?: string;
  hasPopup: boolean;
  defaultTitle: string;
  permissions: string[];
  optionalPermissions: string[];
  hostPermissions: string[];
  contentScriptMatches: string[];
  commands: BrowserExtensionCommand[];
  serviceWorkerStatus: BrowserExtensionServiceWorkerStatus;
  hasBackgroundPage: boolean;
  errors: BrowserExtensionError[];
  loadError?: string;
  updateAvailable?: boolean;
  latestVersion?: string;
};

/**
 * Live toolbar action state for a browser extension on a given tab.
 */
export type BrowserExtensionActionState = {
  extensionId: string;
  title: string;
  badgeText: string;
  badgeBackgroundColor: string;
  badgeTextColor: string;
  iconUrl?: string;
  popupUrl?: string;
  hasPopup: boolean;
  enabled: boolean;
};

/**
 * Serialized extension context menu item rendered inside LynxHub's custom context menu.
 */
export type BrowserExtensionContextMenuItem = {
  id: string;
  extensionId: string;
  extensionName: string;
  extensionIcon?: string;
  title: string;
  type: 'normal' | 'checkbox' | 'radio' | 'separator';
  checked?: boolean;
  enabled: boolean;
  visible: boolean;
  parentId?: string;
  children?: BrowserExtensionContextMenuItem[];
};

/**
 * Snapshot of chrome.storage areas for a browser extension.
 */
export type BrowserExtensionStorageSnapshot = {
  local: Record<string, unknown>;
  sync: Record<string, unknown>;
  session: Record<string, unknown>;
};

/**
 * Global browser extension preferences persisted inside BrowserStorage.
 */
export type BrowserExtensionsSettings = {
  enabled: boolean;
  autoUpdate: boolean;
  enableInQuickWeb: boolean;
  developerMode: boolean;
};

/**
 * Progress event emitted while installing or updating a browser extension.
 */
export type BrowserExtensionInstallProgress = {
  stage: 'downloading' | 'extracting' | 'loading' | 'done' | 'error';
  message: string;
  extensionId?: string;
  progress?: number;
};

/**
 * Metadata preview fetched from Chrome Web Store or Microsoft Edge Add-ons.
 */
export type BrowserExtensionStorePreview = {
  id: string;
  source: 'chrome-web-store' | 'edge-addons';
  name?: string;
  version?: string;
  description?: string;
  developer?: string;
  logoUrl?: string;
  storeUrl: string;
};

/**
 * Patchable per-extension configuration fields.
 */
export type BrowserExtensionUpdateConfig = Partial<
  Pick<
    BrowserExtensionRecord,
    | 'pinned'
    | 'allowFileAccess'
    | 'allowInQuickWeb'
    | 'siteAccessMode'
    | 'allowedSites'
    | 'grantedPermissions'
    | 'autoUpdate'
  >
>;
