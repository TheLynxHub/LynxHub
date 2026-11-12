import {XTermAPI} from '@lynx/components/XTermCore';
import ptyIpc from '@lynx_shared/ipc/pty';
import utilsIpc from '@lynx_shared/ipc/utils';
import {isEmpty} from 'lodash-es';
import {Dispatch, RefObject, SetStateAction, useCallback, useEffect, useRef} from 'react';

type UseTerminalSetupProps = {
  id: string;
  xtermRef: RefObject<XTermAPI | null>;
  clearTerminal: RefObject<(() => void) | undefined>;
  setSelectedTerminalText: Dispatch<SetStateAction<string>>;
  quickHotkeySet: Set<string>;
  handleTerminalKeyEvent?: (e: KeyboardEvent) => boolean;
  copySelection: () => void;
  pasteFromClipboard: () => Promise<void>;
};

export function useTerminalSetup({
  id,
  xtermRef,
  clearTerminal,
  setSelectedTerminalText,
  quickHotkeySet,
  handleTerminalKeyEvent,
  copySelection,
  pasteFromClipboard,
}: UseTerminalSetupProps) {
  const contextMenuCleanupRef = useRef<(() => void) | null>(null);
  const handleTerminalKeyEventRef = useRef(handleTerminalKeyEvent);

  useEffect(() => {
    handleTerminalKeyEventRef.current = handleTerminalKeyEvent;
  }, [handleTerminalKeyEvent]);

  // Cleanup context menu listener on unmount
  useEffect(() => {
    return () => {
      contextMenuCleanupRef.current?.();
    };
  }, []);

  // Handle terminal ready callback
  const handleTerminalReady = useCallback(
    (api: XTermAPI) => {
      xtermRef.current = api;
      if (api.terminal) api.terminal.focus();

      // Setup clear terminal ref

      clearTerminal.current = () => api.clear();

      // Setup selection change handler
      api.terminal.onSelectionChange(() => setSelectedTerminalText(api.getSelection()));

      // Setup custom key handler
      api.terminal.attachCustomKeyEventHandler(e => {
        if (handleTerminalKeyEventRef.current?.(e)) {
          e.preventDefault();
          return false;
        }

        const key = e.key.toLowerCase();
        const lookupKey = `${key}|${e.ctrlKey ? 1 : 0}${e.shiftKey ? 1 : 0}${e.altKey ? 1 : 0}${e.metaKey ? 1 : 0}`;
        if (quickHotkeySet.has(lookupKey)) {
          return false;
        }

        const isCmdOrCtrl = e.ctrlKey || e.metaKey;

        if (e.key === 'f' && isCmdOrCtrl) {
          return false;
        }

        // Chromium does not fire a DOM paste event on <textarea> when the clipboard only holds OS files.
        if (key === 'v' && isCmdOrCtrl && !e.shiftKey && !e.altKey) {
          if (e.type === 'keydown') {
            e.preventDefault();
            void pasteFromClipboard();
          }
          return false;
        }

        const selection = api.getSelection();
        if (!selection) return true;

        const hasSelection = !isEmpty(selection);

        if (e.key === 'c' && isCmdOrCtrl && hasSelection) {
          return false;
        }

        if ((e.key === 'Backspace' || e.key === 'Delete') && hasSelection) {
          const backspaces = '\b'.repeat(selection.length);
          ptyIpc.write(id, backspaces);
          api.clearSelection();
          return false;
        }

        return true;
      });

      // Setup context menu & native file paste handlers
      const terminalContainer = api.terminal.element?.parentElement;
      const handleContextMenu = () => {
        if (!isEmpty(api.getSelection())) {
          copySelection();
        } else {
          void pasteFromClipboard();
        }
      };

      const handlePaste = (e: ClipboardEvent) => {
        const plainText = e.clipboardData?.getData('text/plain');
        const hasFiles =
          (e.clipboardData?.files?.length ?? 0) > 0 || Boolean(e.clipboardData?.types?.includes('Files'));
        // Let normal text-only pastes flow through xterm.js without an IPC round-trip.
        if (plainText && !hasFiles) return;

        e.preventDefault();
        e.stopPropagation();

        utilsIpc
          .getClipboardFilePaths()
          .then(filePaths => {
            const textToPaste = filePaths || plainText;
            if (textToPaste) api.terminal.paste(textToPaste);
          })
          .catch(() => {
            if (plainText) api.terminal.paste(plainText);
          });
      };

      terminalContainer?.addEventListener('contextmenu', handleContextMenu);
      terminalContainer?.addEventListener('paste', handlePaste, {capture: true});

      // Store cleanup function in ref
      contextMenuCleanupRef.current = () => {
        terminalContainer?.removeEventListener('contextmenu', handleContextMenu);
        terminalContainer?.removeEventListener('paste', handlePaste, {capture: true});
      };
    },
    [clearTerminal, setSelectedTerminalText, id, copySelection, pasteFromClipboard, quickHotkeySet, xtermRef],
  );

  return {handleTerminalReady};
}
