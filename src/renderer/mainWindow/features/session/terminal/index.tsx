import XTermCore, {XTermAPI} from '@lynx/components/XTermCore';
import {RunningCard} from '@lynx/types';
import {SearchAddon} from '@xterm/addon-search';
import {SerializeAddon} from '@xterm/addon-serialize';
import {Dispatch, memo, RefObject, SetStateAction, useCallback, useEffect, useMemo} from 'react';

import {useTabsState} from '../../../redux/reducers/tabs';
import {useTerminalState} from '../../../redux/reducers/terminal';
import {isBookmarksBarVisible} from '../../bookmarks/BookmarksBar';
import {useBookmarks} from '../../bookmarks/useBookmarks';
import TerminalStickyScroll from './components/TerminalStickyScroll';
import {useTerminalBrowserIntegration} from './hooks/useTerminalBrowserIntegration';
import {useTerminalClipboard} from './hooks/useTerminalClipboard';
import {useTerminalCommandNavigation} from './hooks/useTerminalCommandNavigation';
import {useTerminalCwdSync} from './hooks/useTerminalCwdSync';
import {useTerminalHotkeys} from './hooks/useTerminalHotkeys';
import {useTerminalProgress} from './hooks/useTerminalProgress';
import {useTerminalResize} from './hooks/useTerminalResize';
import {useTerminalSetup} from './hooks/useTerminalSetup';
import {useTerminalStickyScroll} from './hooks/useTerminalStickyScroll';

type Props = {
  runningCard: RunningCard;
  serializeAddon: SerializeAddon;
  searchAddon: SearchAddon;
  clearTerminal: RefObject<(() => void) | undefined>;
  setSelectedTerminalText: Dispatch<SetStateAction<string>>;
  xtermRef: RefObject<XTermAPI | null>;
};

const Terminal = memo(
  ({runningCard, serializeAddon, searchAddon, clearTerminal, setSelectedTerminalText, xtermRef}: Props) => {
    const {webUIAddress, id, currentView, tabId, type} = useMemo(() => runningCard, [runningCard]);
    const activeTab = useTabsState('activeTab');
    const stickyScrollEnabled = useTerminalState('stickyScroll') ?? true;
    const {visibility} = useBookmarks();

    const isBarVisible = isBookmarksBarVisible(visibility, runningCard);

    useEffect(() => {
      if (currentView === 'terminal' && activeTab === tabId) {
        const term = xtermRef.current?.terminal;
        if (term) term.focus();
      }
    }, [currentView, activeTab, tabId]);

    // 1. Command Navigation & Hotkeys
    const {scrollToPreviousCommand, scrollToNextCommand, selectCurrentCommandOutput} =
      useTerminalCommandNavigation(xtermRef);
    const {quickHotkeySet, handleTerminalKeyEvent} = useTerminalHotkeys({
      tabId,
      isTerminalView: currentView === 'terminal',
      onPreviousCommand: scrollToPreviousCommand,
      onNextCommand: scrollToNextCommand,
      onSelectCommandOutput: selectCurrentCommandOutput,
    });

    // 2. Clipboard
    const {copySelection, pasteFromClipboard} = useTerminalClipboard(xtermRef, serializeAddon);

    // 3. Browser Integration
    useTerminalBrowserIntegration(id, tabId, webUIAddress);

    // 4. Progress
    const {handleProgress} = useTerminalProgress(tabId);

    // 5. Resize
    useTerminalResize(xtermRef, currentView);

    // 6. Setup (Ready handler) & Live CWD sync
    const {handleTerminalReady} = useTerminalSetup({
      id,
      xtermRef,
      clearTerminal,
      setSelectedTerminalText,
      quickHotkeySet,
      handleTerminalKeyEvent,
      copySelection,
      pasteFromClipboard,
    });
    const {attachCwdListener} = useTerminalCwdSync(tabId);

    // 7. Sticky Scroll
    const {stickyCommand, stickyStatus, stickyDuration, scrollToStickyCommand} = useTerminalStickyScroll(
      xtermRef,
      stickyScrollEnabled,
    );

    const onTerminalReady = useCallback(
      (api: XTermAPI) => {
        handleTerminalReady(api);
        attachCwdListener(api);
      },
      [handleTerminalReady, attachCwdListener],
    );

    const terminalTopClass = isBarVisible ? 'top-[72px]!' : 'top-10!';

    return (
      <div className={`${currentView === 'terminal' ? 'block' : 'hidden'}`}>
        <div
          className={
            `absolute inset-0 ${terminalTopClass} overflow-hidden bg-white pr-1 ` + 'shadow-md dark:bg-LynxNearBlack'
          }>
          {stickyScrollEnabled && (
            <TerminalStickyScroll
              status={stickyStatus}
              command={stickyCommand}
              duration={stickyDuration}
              onScrollToCommand={scrollToStickyCommand}
            />
          )}
          <XTermCore
            id={id}
            type={type}
            ref={xtermRef}
            searchAddon={searchAddon}
            onReady={onTerminalReady}
            onProgress={handleProgress}
            serializeAddon={serializeAddon}
          />
        </div>
      </div>
    );
  },
);

export default Terminal;
