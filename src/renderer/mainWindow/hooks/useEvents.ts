import {
  useAppTitleEvents,
  useBookmarksEvents,
  useBrowserEvents,
  useBrowserExtensionEvents,
  useCheckCardsUpdate,
  useCheckPluginsUpdate,
  useContextEvents,
  useHotkeyEvents,
  useIpcEvents,
  useListenForUpdateError,
  useNewTabEvents,
  useOnlineEvents,
  useShowToast,
  useStorageData,
  useUserAccount,
} from './events';

/** Listening for various app events and modify redux states */
export default function useAppEvents() {
  useCheckCardsUpdate();
  useCheckPluginsUpdate();
  useOnlineEvents();
  useStorageData();
  useUserAccount();
  useIpcEvents();
  useAppTitleEvents();
  useHotkeyEvents();
  useNewTabEvents();
  useBrowserEvents();
  useBrowserExtensionEvents();
  useBookmarksEvents();
  useContextEvents();
  useShowToast();
  useListenForUpdateError();
}
