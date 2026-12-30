import {browserExtensionsActions} from '@lynx/redux/reducers/browserExtensions';
import {useCardsState} from '@lynx/redux/reducers/cards';
import {settingsActions} from '@lynx/redux/reducers/settings';
import {tabsActions, useTabsState} from '@lynx/redux/reducers/tabs';
import {AppDispatch, getStore} from '@lynx/redux/store';
import {defaultTabItem} from '@lynx/utils/constants';
import {PageID, PageTitles} from '@lynx_common/consts';
import browserExtensionsIpc from '@lynx_shared/ipc/browserExtensions';
import {useEffect} from 'react';
import {useDispatch} from 'react-redux';

const SETTINGS_BROWSER_EXTENSIONS_SECTION_ID = 'settings_browser_extensions_elem';

/**
 * Hydrates browser extension state, listens for main-process push events,
 * and keeps the active browser view synced for toolbar action badges and chrome.tabs.
 */
export const useBrowserExtensionEvents = () => {
  const dispatch = useDispatch<AppDispatch>();
  const activeTab = useTabsState('activeTab');
  const runningCards = useCardsState('runningCard');

  // Hydrate initial extensions, settings, and action states + subscribe to push events
  useEffect(() => {
    let mounted = true;

    const hydrate = async () => {
      try {
        const [extensions, settings, actionStates] = await Promise.all([
          browserExtensionsIpc.getAll(),
          browserExtensionsIpc.getSettings(),
          browserExtensionsIpc.getActionStates(),
        ]);
        if (!mounted) return;
        dispatch(browserExtensionsActions.setExtensions(extensions));
        dispatch(browserExtensionsActions.setSettings(settings));
        dispatch(browserExtensionsActions.setActionStates(actionStates));
      } catch (err) {
        console.warn('[BrowserExtensions] Failed to hydrate initial state:', err);
        if (mounted) {
          dispatch(browserExtensionsActions.setLoaded(true));
        }
      }
    };

    hydrate();

    const offList = browserExtensionsIpc.onListChanged(extensions => {
      dispatch(browserExtensionsActions.setExtensions(extensions));
    });

    const offActionStates = browserExtensionsIpc.onActionStatesChanged(states => {
      dispatch(browserExtensionsActions.setActionStates(states));
    });

    const offPopupState = browserExtensionsIpc.onPopupStateChanged(extensionId => {
      dispatch(browserExtensionsActions.setOpenPopupExtensionId(extensionId));
    });

    const offErrorAdded = browserExtensionsIpc.onErrorAdded((extensionId, error) => {
      dispatch(browserExtensionsActions.addExtensionError({extensionId, error}));
    });

    const offInstallProgress = browserExtensionsIpc.onInstallProgress(progress => {
      dispatch(browserExtensionsActions.setInstallProgress(progress));
    });

    const offSettings = browserExtensionsIpc.onSettingsChanged(settings => {
      dispatch(browserExtensionsActions.setSettings(settings));
    });

    const offOpenManagePage = browserExtensionsIpc.onOpenManagePage(payload => {
      const action = payload?.action ?? 'manage';
      dispatch(
        browserExtensionsActions.setPendingManageAction({
          action,
          extensionId: payload?.extensionId,
        }),
      );
      dispatch(
        settingsActions.setSettingsState({
          key: 'selectedSection',
          value: SETTINGS_BROWSER_EXTENSIONS_SECTION_ID,
        }),
      );

      // Navigate cleanly without clobbering a running browser/terminal session tab
      const state = getStore().getState();
      const {tabs, activeTab: currentActiveTab} = state.tabs;
      const currentRunningCards = state.cards.runningCard;
      const runningTabIds = new Set(currentRunningCards.map(card => card.tabId));

      const existingSettingsTab = tabs.find(tab => tab.pageID === PageID.settings && !runningTabIds.has(tab.id));
      if (existingSettingsTab) {
        dispatch(tabsActions.setActiveTab(existingSettingsTab.id));
      } else if (!runningTabIds.has(currentActiveTab)) {
        dispatch(tabsActions.setActivePage({pageID: PageID.settings, title: PageTitles.settings}));
      } else {
        dispatch(
          tabsActions.addTab({
            ...defaultTabItem,
            pageID: PageID.settings,
            title: PageTitles.settings,
            background: false,
          }),
        );
      }
    });

    return () => {
      mounted = false;
      offList();
      offActionStates();
      offPopupState();
      offErrorAdded();
      offInstallProgress();
      offSettings();
      offOpenManagePage();
    };
  }, [dispatch]);

  // Sync active browser view & refresh per-tab action states whenever active tab/view changes
  const activeCard = runningCards.find(card => card.tabId === activeTab);
  const activeBrowserId =
    activeCard && activeCard.type !== 'terminal' && activeCard.currentView === 'browser' ? activeCard.id : null;
  const activeTabId = activeBrowserId ? activeTab : null;

  useEffect(() => {
    let cancelled = false;
    browserExtensionsIpc.setActiveBrowser({browserId: activeBrowserId, tabId: activeTabId});

    browserExtensionsIpc
      .getActionStates(activeBrowserId ?? undefined)
      .then(states => {
        if (!cancelled) {
          dispatch(browserExtensionsActions.setActionStates(states));
        }
      })
      .catch(() => {
        // Ignore transient startup/shutdown errors
      });

    return () => {
      cancelled = true;
    };
  }, [activeBrowserId, activeTabId, dispatch]);
};
