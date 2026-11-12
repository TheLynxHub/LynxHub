import useHotkeyPress from '@lynx/hooks/hotkeys';
import {useHotkeysState} from '@lynx/redux/reducers/hotkeys';
import {useTabsState} from '@lynx/redux/reducers/tabs';
import {useTerminalState} from '@lynx/redux/reducers/terminal';
import {Get_Default_Hotkeys, Hotkey_Names} from '@lynx_common/consts/hotkeys';
import {LynxHotkey} from '@lynx_common/types/ipc';
import {useCallback, useEffect, useMemo, useRef} from 'react';

export type UseTerminalHotkeysOptions = {
  tabId?: string;
  isTerminalView?: boolean;
  onPreviousCommand?: () => boolean | void;
  onNextCommand?: () => boolean | void;
  onSelectCommandOutput?: () => boolean | void;
};

type TerminalNavAction = 'prev' | 'next' | 'selectOutput';

function matchesHotkeyEvent(e: KeyboardEvent, hotkey: LynxHotkey | undefined): boolean {
  if (!hotkey?.key) return false;
  const targetKey = hotkey.key.toLowerCase();
  const eventKey = e.key.toLowerCase();
  const keyMatches = eventKey === targetKey || (targetKey.length === 1 && e.code === `Key${targetKey.toUpperCase()}`);
  if (!keyMatches) return false;

  return (
    e.ctrlKey === !!hotkey.control &&
    e.shiftKey === !!hotkey.shift &&
    e.altKey === !!hotkey.alt &&
    e.metaKey === !!hotkey.meta
  );
}

export function useTerminalHotkeys(options?: UseTerminalHotkeysOptions) {
  const hotkeys = useHotkeysState('hotkeys');
  const quickCommands = useTerminalState('quickCommands');
  const activeTab = useTabsState('activeTab');

  const {tabId, isTerminalView = false, onPreviousCommand, onNextCommand, onSelectCommandOutput} = options ?? {};
  const isActiveTerminal = Boolean(tabId) && isTerminalView && activeTab === tabId;

  const callbacksRef = useRef({onPreviousCommand, onNextCommand, onSelectCommandOutput});
  useEffect(() => {
    callbacksRef.current = {onPreviousCommand, onNextCommand, onSelectCommandOutput};
  }, [onPreviousCommand, onNextCommand, onSelectCommandOutput]);

  const lastTriggeredRef = useRef<{action: TerminalNavAction; time: number}>({action: 'prev', time: 0});

  const triggerAction = useCallback((action: TerminalNavAction) => {
    const now = Date.now();
    if (lastTriggeredRef.current.action === action && now - lastTriggeredRef.current.time < 50) {
      return;
    }
    lastTriggeredRef.current = {action, time: now};

    const {onPreviousCommand: prev, onNextCommand: next, onSelectCommandOutput: select} = callbacksRef.current;
    if (action === 'prev') prev?.();
    else if (action === 'next') next?.();
    else select?.();
  }, []);

  const navHotkeys = useMemo(() => {
    const safeHotkeys = Array.isArray(hotkeys) ? hotkeys : [];
    const defaults = Get_Default_Hotkeys();
    const resolve = (name: string) => safeHotkeys.find(h => h.name === name) ?? defaults.find(h => h.name === name);
    return {
      prev: resolve(Hotkey_Names.terminalPrevCommand),
      next: resolve(Hotkey_Names.terminalNextCommand),
      selectOutput: resolve(Hotkey_Names.terminalSelectCommandOutput),
    };
  }, [hotkeys]);

  const matchNavAction = useCallback(
    (e: KeyboardEvent): TerminalNavAction | null => {
      if (matchesHotkeyEvent(e, navHotkeys.prev)) return 'prev';
      if (matchesHotkeyEvent(e, navHotkeys.next)) return 'next';
      if (matchesHotkeyEvent(e, navHotkeys.selectOutput)) return 'selectOutput';

      // Keep Ctrl+Alt+Up/Down as secondary fallback when OS/driver allows it through
      if (e.ctrlKey && e.altKey && !e.shiftKey && !e.metaKey) {
        if (e.key === 'ArrowUp') return 'prev';
        if (e.key === 'ArrowDown') return 'next';
      }

      return null;
    },
    [navHotkeys],
  );

  // Handle configurable hotkeys when intercepted by Electron main before-input-event
  useHotkeyPress([
    {
      name: Hotkey_Names.terminalPrevCommand,
      method: isActiveTerminal ? () => triggerAction('prev') : null,
    },
    {
      name: Hotkey_Names.terminalNextCommand,
      method: isActiveTerminal ? () => triggerAction('next') : null,
    },
    {
      name: Hotkey_Names.terminalSelectCommandOutput,
      method: isActiveTerminal ? () => triggerAction('selectOutput') : null,
    },
  ]);

  const quickHotkeySet = useMemo(() => {
    const quickNames = [
      Hotkey_Names.terminalQuick1,
      Hotkey_Names.terminalQuick2,
      Hotkey_Names.terminalQuick3,
      Hotkey_Names.terminalQuick4,
      Hotkey_Names.terminalQuick5,
      Hotkey_Names.terminalQuick6,
    ];
    const set = new Set<string>();

    const safeHotkeys = Array.isArray(hotkeys) ? hotkeys : [];

    for (let index = 0; index < quickNames.length; index += 1) {
      const quick = quickCommands[index];
      if (!quick?.command) continue;

      const hotkey = safeHotkeys.find(item => item.name === quickNames[index]);
      if (!hotkey?.key) continue;

      const key = hotkey.key.toLowerCase();
      set.add(`${key}|${hotkey.control ? 1 : 0}${hotkey.shift ? 1 : 0}${hotkey.alt ? 1 : 0}${hotkey.meta ? 1 : 0}`);
    }

    return set;
  }, [hotkeys, quickCommands]);

  const handleTerminalKeyEvent = useCallback(
    (e: KeyboardEvent): boolean => {
      const action = matchNavAction(e);
      if (!action) return false;

      if (e.type === 'keydown') {
        triggerAction(action);
      }

      return true;
    },
    [matchNavAction, triggerAction],
  );

  // Capture-phase window listener ensures shortcuts work before xterm consumes arrows/keys,
  // even across HMR or when focus is outside xterm (e.g. topbar buttons).
  useEffect(() => {
    if (!isActiveTerminal) return;

    const handleWindowKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;

      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target.isContentEditable) &&
        !target.classList.contains('xterm-helper-textarea')
      ) {
        return;
      }

      if (handleTerminalKeyEvent(e)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    window.addEventListener('keydown', handleWindowKeyDown, true);
    return () => window.removeEventListener('keydown', handleWindowKeyDown, true);
  }, [isActiveTerminal, handleTerminalKeyEvent]);

  return {quickHotkeySet, handleTerminalKeyEvent};
}
