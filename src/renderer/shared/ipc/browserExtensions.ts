import {browserExtensionsChannels} from '@lynx_common/consts/ipcChannels/browserExtensions';
import type {
  BrowserExtensionActionState,
  BrowserExtensionError,
  BrowserExtensionInfo,
  BrowserExtensionInstallProgress,
  BrowserExtensionsSettings,
  BrowserExtensionStorageSnapshot,
  BrowserExtensionStorePreview,
  BrowserExtensionUpdateConfig,
} from '@lynx_common/types/browserExtensions';

import lynxIpc from './lynxIpc';

export type ExtensionAnchorRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ExtensionSourceWindow = 'main' | 'quickweb';

export type ExtensionManagePagePayload = {
  action?: 'manage' | 'install' | 'details';
  extensionId?: string;
};

const browserExtensionsIpc = {
  // Invokes
  getAll: () => lynxIpc.invoke<BrowserExtensionInfo[]>(browserExtensionsChannels.getAll),
  getOne: (id: string) => lynxIpc.invoke<BrowserExtensionInfo | null>(browserExtensionsChannels.getOne, id),
  getSettings: () => lynxIpc.invoke<BrowserExtensionsSettings>(browserExtensionsChannels.getSettings),
  updateSettings: (patch: Partial<BrowserExtensionsSettings>) =>
    lynxIpc.invoke<BrowserExtensionsSettings>(browserExtensionsChannels.updateSettings, patch),
  installFromStore: (input: string, preferredSource?: 'chrome-web-store' | 'edge-addons') =>
    lynxIpc.invoke<BrowserExtensionInfo>(browserExtensionsChannels.installFromStore, input, preferredSource),
  previewStoreExtension: (input: string, preferredSource?: 'chrome-web-store' | 'edge-addons') =>
    lynxIpc.invoke<BrowserExtensionStorePreview>(
      browserExtensionsChannels.previewStoreExtension,
      input,
      preferredSource,
    ),
  installFromFile: (filePath: string) =>
    lynxIpc.invoke<BrowserExtensionInfo>(browserExtensionsChannels.installFromFile, filePath),
  installUnpacked: (dirPath: string) =>
    lynxIpc.invoke<BrowserExtensionInfo>(browserExtensionsChannels.installUnpacked, dirPath),
  uninstall: (id: string) => lynxIpc.invoke<boolean>(browserExtensionsChannels.uninstall, id),
  setEnabled: (id: string, enabled: boolean) =>
    lynxIpc.invoke<BrowserExtensionInfo | null>(browserExtensionsChannels.setEnabled, id, enabled),
  setPinned: (id: string, pinned: boolean) =>
    lynxIpc.invoke<BrowserExtensionInfo | null>(browserExtensionsChannels.setPinned, id, pinned),
  reorderToolbar: (orderedIds: string[]) =>
    lynxIpc.invoke<BrowserExtensionInfo[]>(browserExtensionsChannels.reorderToolbar, orderedIds),
  updateConfig: (id: string, patch: BrowserExtensionUpdateConfig) =>
    lynxIpc.invoke<BrowserExtensionInfo | null>(browserExtensionsChannels.updateConfig, id, patch),
  reload: (id: string) => lynxIpc.invoke<BrowserExtensionInfo | null>(browserExtensionsChannels.reload, id),
  checkUpdates: () => lynxIpc.invoke<BrowserExtensionInfo[]>(browserExtensionsChannels.checkUpdates),
  updateExtension: (id: string) =>
    lynxIpc.invoke<BrowserExtensionInfo | null>(browserExtensionsChannels.updateExtension, id),
  updateAllExtensions: () => lynxIpc.invoke<BrowserExtensionInfo[]>(browserExtensionsChannels.updateAllExtensions),
  openOptionsPage: (id: string) => lynxIpc.invoke<boolean>(browserExtensionsChannels.openOptionsPage, id),
  openExtensionPage: (id: string, relativePath: string) =>
    lynxIpc.invoke<boolean>(browserExtensionsChannels.openExtensionPage, id, relativePath),
  openPopup: (id: string, anchor: ExtensionAnchorRect, sourceWindow?: ExtensionSourceWindow) =>
    lynxIpc.invoke<boolean>(browserExtensionsChannels.openPopup, id, anchor, sourceWindow),
  closePopup: () => lynxIpc.invoke<void>(browserExtensionsChannels.closePopup),
  triggerAction: (id: string, anchor: ExtensionAnchorRect, sourceWindow?: ExtensionSourceWindow) =>
    lynxIpc.invoke<void>(browserExtensionsChannels.triggerAction, id, anchor, sourceWindow),
  getActionStates: (browserId?: string) =>
    lynxIpc.invoke<BrowserExtensionActionState[]>(browserExtensionsChannels.getActionStates, browserId),
  inspectBackground: (id: string) => lynxIpc.invoke<boolean>(browserExtensionsChannels.inspectBackground, id),
  inspectPopup: (id: string, anchor: ExtensionAnchorRect, sourceWindow?: ExtensionSourceWindow) =>
    lynxIpc.invoke<boolean>(browserExtensionsChannels.inspectPopup, id, anchor, sourceWindow),
  wakeServiceWorker: (id: string) => lynxIpc.invoke<boolean>(browserExtensionsChannels.wakeServiceWorker, id),
  getErrors: (id: string) => lynxIpc.invoke<BrowserExtensionError[]>(browserExtensionsChannels.getErrors, id),
  clearErrors: (id: string) => lynxIpc.invoke<void>(browserExtensionsChannels.clearErrors, id),
  getStorage: (id: string) => lynxIpc.invoke<BrowserExtensionStorageSnapshot>(browserExtensionsChannels.getStorage, id),
  clearStorage: (id: string, area?: 'local' | 'sync' | 'session' | 'all') =>
    lynxIpc.invoke<void>(browserExtensionsChannels.clearStorage, id, area),
  pickUnpackedFolder: () => lynxIpc.invoke<string | null>(browserExtensionsChannels.pickUnpackedFolder),
  pickExtensionFile: () => lynxIpc.invoke<string | null>(browserExtensionsChannels.pickExtensionFile),
  openExtensionsFolder: () => lynxIpc.invoke<void>(browserExtensionsChannels.openExtensionsFolder),
  openInstallFolder: (id: string) => lynxIpc.invoke<void>(browserExtensionsChannels.openInstallFolder, id),
  triggerCommand: (id: string, commandName: string) =>
    lynxIpc.invoke<boolean>(browserExtensionsChannels.triggerCommand, id, commandName),

  // Sends
  setActiveBrowser: (payload: {browserId: string | null; tabId: string | null}) =>
    lynxIpc.send(browserExtensionsChannels.setActiveBrowser, payload),
  clickContextMenuItem: (payload: {extensionId: string; menuItemId: string; webContentsId: number; params: any}) =>
    lynxIpc.send(browserExtensionsChannels.clickContextMenuItem, payload),
  openExtensionsMenu: (anchor: ExtensionAnchorRect, sourceWindow?: ExtensionSourceWindow) =>
    lynxIpc.send(browserExtensionsChannels.openExtensionsMenu, anchor, sourceWindow),
  openExtensionIconMenu: (extensionId: string, anchor: ExtensionAnchorRect, sourceWindow?: ExtensionSourceWindow) =>
    lynxIpc.send(browserExtensionsChannels.openExtensionIconMenu, extensionId, anchor, sourceWindow),
  openManagePage: (payload?: ExtensionManagePagePayload) =>
    lynxIpc.send(browserExtensionsChannels.openManagePage, payload),

  // Push listeners
  onListChanged: (callback: (extensions: BrowserExtensionInfo[]) => void): (() => void) =>
    lynxIpc.on(browserExtensionsChannels.onListChanged, callback),
  onActionStatesChanged: (callback: (states: BrowserExtensionActionState[]) => void): (() => void) =>
    lynxIpc.on(browserExtensionsChannels.onActionStatesChanged, callback),
  onPopupStateChanged: (callback: (extensionId: string | null) => void): (() => void) =>
    lynxIpc.on(browserExtensionsChannels.onPopupStateChanged, callback),
  onErrorAdded: (callback: (extensionId: string, error: BrowserExtensionError) => void): (() => void) =>
    lynxIpc.on(browserExtensionsChannels.onErrorAdded, callback),
  onInstallProgress: (callback: (progress: BrowserExtensionInstallProgress | null) => void): (() => void) =>
    lynxIpc.on(browserExtensionsChannels.onInstallProgress, callback),
  onSettingsChanged: (callback: (settings: BrowserExtensionsSettings) => void): (() => void) =>
    lynxIpc.on(browserExtensionsChannels.onSettingsChanged, callback),
  onOpenManagePage: (callback: (payload?: ExtensionManagePagePayload) => void): (() => void) =>
    lynxIpc.on(browserExtensionsChannels.onOpenManagePage, callback),
};

export default browserExtensionsIpc;
