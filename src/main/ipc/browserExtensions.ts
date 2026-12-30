import {browserExtensionsChannels} from '@lynx_common/consts/ipcChannels/browserExtensions';
import type {BrowserExtensionsSettings, BrowserExtensionUpdateConfig} from '@lynx_common/types/browserExtensions';
import type {ExtensionPopupAnchor} from '@lynx_main/browserExtensions/popupManager';
import classHolder from '@lynx_main/managers/classHolder';

import lynxIpc from './ipcWrapper';
import {sendToMain} from './sender';

type ExtensionSourceWindow = 'main' | 'quickweb';
type StoreSource = 'chrome-web-store' | 'edge-addons';
type ManagePagePayload = {action?: 'manage' | 'install' | 'details'; extensionId?: string};

/**
 * Registers all main-process IPC handlers and listeners for Chrome & Edge browser extensions.
 */
export default async function listenBrowserExtensions(): Promise<void> {
  const manager = await classHolder.waitForClass('browserExtensionManager');

  // Invokes
  lynxIpc.handle(browserExtensionsChannels.getAll, () => manager.getAll());
  lynxIpc.handle(browserExtensionsChannels.getOne, (id: string) => manager.getOne(id));
  lynxIpc.handle(browserExtensionsChannels.getSettings, () => manager.getSettings());
  lynxIpc.handle(browserExtensionsChannels.updateSettings, (patch: Partial<BrowserExtensionsSettings>) =>
    manager.updateSettings(patch),
  );
  lynxIpc.handle(browserExtensionsChannels.installFromStore, (input: string, preferredSource?: StoreSource) =>
    manager.installFromStore(input, preferredSource),
  );
  lynxIpc.handle(browserExtensionsChannels.previewStoreExtension, (input: string, preferredSource?: StoreSource) =>
    manager.previewStoreExtension(input, preferredSource),
  );
  lynxIpc.handle(browserExtensionsChannels.installFromFile, (filePath: string) => manager.installFromFile(filePath));
  lynxIpc.handle(browserExtensionsChannels.installUnpacked, (dirPath: string) => manager.installUnpacked(dirPath));
  lynxIpc.handle(browserExtensionsChannels.uninstall, (id: string) => manager.uninstall(id));
  lynxIpc.handle(browserExtensionsChannels.setEnabled, (id: string, enabled: boolean) =>
    manager.setEnabled(id, enabled),
  );
  lynxIpc.handle(browserExtensionsChannels.setPinned, (id: string, pinned: boolean) => manager.setPinned(id, pinned));
  lynxIpc.handle(browserExtensionsChannels.reorderToolbar, (orderedIds: string[]) =>
    manager.reorderToolbar(orderedIds),
  );
  lynxIpc.handle(browserExtensionsChannels.updateConfig, (id: string, patch: BrowserExtensionUpdateConfig) =>
    manager.updateConfig(id, patch),
  );
  lynxIpc.handle(browserExtensionsChannels.reload, (id: string) => manager.reload(id));
  lynxIpc.handle(browserExtensionsChannels.checkUpdates, () => manager.checkUpdates());
  lynxIpc.handle(browserExtensionsChannels.updateExtension, (id: string) => manager.updateExtension(id));
  lynxIpc.handle(browserExtensionsChannels.updateAllExtensions, () => manager.updateAllExtensions());
  lynxIpc.handle(browserExtensionsChannels.openOptionsPage, (id: string) => manager.openOptionsPage(id));
  lynxIpc.handle(browserExtensionsChannels.openExtensionPage, (id: string, relativePath: string) =>
    manager.openExtensionPage(id, relativePath),
  );
  lynxIpc.handle(
    browserExtensionsChannels.openPopup,
    (id: string, anchor: ExtensionPopupAnchor, sourceWindow?: ExtensionSourceWindow) =>
      manager.openPopup(id, anchor, sourceWindow),
  );
  lynxIpc.handle(browserExtensionsChannels.closePopup, () => manager.closePopup());
  lynxIpc.handle(
    browserExtensionsChannels.triggerAction,
    (id: string, anchor: ExtensionPopupAnchor, sourceWindow?: ExtensionSourceWindow) =>
      manager.triggerAction(id, anchor, sourceWindow),
  );
  lynxIpc.handle(browserExtensionsChannels.getActionStates, (browserId?: string) => manager.getActionStates(browserId));
  lynxIpc.handle(browserExtensionsChannels.inspectBackground, (id: string) => manager.inspectBackground(id));
  lynxIpc.handle(
    browserExtensionsChannels.inspectPopup,
    (id: string, anchor: ExtensionPopupAnchor, sourceWindow?: ExtensionSourceWindow) =>
      manager.inspectPopup(id, anchor, sourceWindow),
  );
  lynxIpc.handle(browserExtensionsChannels.wakeServiceWorker, (id: string) => manager.wakeServiceWorker(id));
  lynxIpc.handle(browserExtensionsChannels.getErrors, (id: string) => manager.getErrors(id));
  lynxIpc.handle(browserExtensionsChannels.clearErrors, (id: string) => manager.clearErrors(id));
  lynxIpc.handle(browserExtensionsChannels.getStorage, (id: string) => manager.getStorage(id));
  lynxIpc.handle(browserExtensionsChannels.clearStorage, (id: string, area?: 'local' | 'sync' | 'session' | 'all') =>
    manager.clearStorage(id, area),
  );
  lynxIpc.handle(browserExtensionsChannels.pickUnpackedFolder, () => manager.pickUnpackedFolder());
  lynxIpc.handle(browserExtensionsChannels.pickExtensionFile, () => manager.pickExtensionFile());
  lynxIpc.handle(browserExtensionsChannels.openExtensionsFolder, () => manager.openExtensionsFolder());
  lynxIpc.handle(browserExtensionsChannels.openInstallFolder, (id: string) => manager.openInstallFolder(id));
  lynxIpc.handle(browserExtensionsChannels.triggerCommand, (id: string, commandName: string) =>
    manager.triggerCommand(id, commandName),
  );

  // Sends
  lynxIpc.on(
    browserExtensionsChannels.setActiveBrowser,
    (payload: {browserId: string | null; tabId: string | null}) => {
      manager.setActiveBrowser(payload);
    },
  );

  lynxIpc.on(
    browserExtensionsChannels.clickContextMenuItem,
    (payload: {extensionId: string; menuItemId: string; webContentsId: number; params: any}) => {
      manager.clickContextMenuItem(payload);
    },
  );

  lynxIpc.on(
    browserExtensionsChannels.openExtensionsMenu,
    (anchor: ExtensionPopupAnchor, sourceWindow?: ExtensionSourceWindow) => {
      void classHolder.contextMenuManager?.showBrowserExtensionsMenu(anchor, sourceWindow ?? 'main');
    },
  );

  lynxIpc.on(
    browserExtensionsChannels.openExtensionIconMenu,
    (extensionId: string, anchor: ExtensionPopupAnchor, sourceWindow?: ExtensionSourceWindow) => {
      void classHolder.contextMenuManager?.showExtensionIconMenu(extensionId, anchor, sourceWindow ?? 'main');
    },
  );

  lynxIpc.on(browserExtensionsChannels.openManagePage, (payload?: ManagePagePayload) => {
    const mainWin = classHolder.appManager?.getMainWindow();
    if (mainWin && !mainWin.isDestroyed()) {
      if (mainWin.isMinimized()) mainWin.restore();
      mainWin.show();
      mainWin.focus();
    }
    sendToMain(browserExtensionsChannels.onOpenManagePage, payload ?? {action: 'manage'});
  });
}
