import {XTermAPI} from '@lynx/components/XTermCore';
import {tabsActions} from '@lynx/redux/reducers/tabs';
import {terminalActions} from '@lynx/redux/reducers/terminal';
import {AppDispatch} from '@lynx/redux/store';
import {IDisposable} from '@xterm/xterm';
import {useCallback, useEffect, useRef} from 'react';
import {useDispatch} from 'react-redux';

/**
 * Syncs live shell integration CWD updates to Redux tab state and persistent cdHistory.
 */
export function useTerminalCwdSync(tabId: string) {
  const dispatch = useDispatch<AppDispatch>();
  const disposableRef = useRef<IDisposable | null>(null);

  const syncCwd = useCallback(
    (cwd: string) => {
      if (!cwd) return;
      dispatch(tabsActions.setTabCwd({tabID: tabId, cwd}));
      dispatch(terminalActions.addCdHistory(cwd));
    },
    [dispatch, tabId],
  );

  const attachCwdListener = useCallback(
    (api: XTermAPI) => {
      disposableRef.current?.dispose();
      disposableRef.current = null;

      const addon = api.shellIntegrationAddon;
      if (!addon) return;

      if (addon.cwd) {
        syncCwd(addon.cwd);
      }

      disposableRef.current = addon.onCwdChange(syncCwd);
    },
    [syncCwd],
  );

  useEffect(() => {
    return () => {
      disposableRef.current?.dispose();
      disposableRef.current = null;
    };
  }, []);

  return {attachCwdListener};
}
