import {XTermAPI} from '@lynx/components/XTermCore';
import {IDisposable} from '@xterm/xterm';
import {RefObject, useCallback, useEffect, useState} from 'react';

import TerminalCommand, {CommandStatus} from '../commandDetection/TerminalCommand';

export interface StickyCommandState {
  command: TerminalCommand;
  status: CommandStatus;
  duration?: number;
}

function findStickyCommand(api: XTermAPI | null): TerminalCommand | null {
  const term = api?.terminal;
  const store = api?.commandDetectionStore;
  if (!term || !store) return null;

  // Alternate screen buffer (e.g. vim, less, htop) has no command scrollback
  if (term.buffer.active.type === 'alternate') return null;

  const viewportY = term.buffer.active.viewportY;
  const commands = store
    .getCommands()
    .filter(
      cmd =>
        !cmd.disposed &&
        !cmd.commandStartMarker.isDisposed &&
        cmd.commandStartMarker.line >= 0 &&
        Boolean(cmd.command.trim()),
    )
    .sort((a, b) => a.commandStartMarker.line - b.commandStartMarker.line);

  for (let i = commands.length - 1; i >= 0; i -= 1) {
    const cmd = commands[i];
    const startLine = cmd.commandStartMarker.line;
    if (startLine >= viewportY) continue;

    const range = cmd.getOutputRange(term);
    if (!range) continue;

    if (viewportY <= range.endLine) {
      return cmd;
    }
  }

  return null;
}

/**
 * Tracks which terminal command's output is currently scrolled under the top of the viewport.
 */
export function useTerminalStickyScroll(xtermRef: RefObject<XTermAPI | null>, enabled: boolean) {
  const [stickyState, setStickyState] = useState<StickyCommandState | null>(null);

  useEffect(() => {
    if (!enabled) {
      setStickyState(null);
      return;
    }

    const disposables: IDisposable[] = [];
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let attached = false;

    const updateSticky = () => {
      const cmd = findStickyCommand(xtermRef.current);
      if (!cmd) {
        setStickyState(prev => (prev === null ? prev : null));
        return;
      }

      setStickyState(prev => {
        if (prev && prev.command.id === cmd.id && prev.status === cmd.status && prev.duration === cmd.duration) {
          return prev;
        }
        return {command: cmd, status: cmd.status, duration: cmd.duration};
      });
    };

    const tryAttach = (): boolean => {
      if (attached) return true;
      const api = xtermRef.current;
      const term = api?.terminal;
      if (!api || !term) return false;

      attached = true;
      updateSticky();

      disposables.push(
        term.onScroll(updateSticky),
        term.onWriteParsed(updateSticky),
        term.onResize(updateSticky),
        term.buffer.onBufferChange(updateSticky),
      );

      if (api.commandDetectionStore) {
        disposables.push(
          api.commandDetectionStore.onCommandsChanged(updateSticky),
          api.commandDetectionStore.onCommandFinished(updateSticky),
        );
      }

      return true;
    };

    if (!tryAttach()) {
      pollTimer = setInterval(() => {
        if (tryAttach() && pollTimer !== null) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
      }, 100);
    }

    return () => {
      if (pollTimer !== null) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      for (const d of disposables) {
        d.dispose();
      }
      disposables.length = 0;
    };
  }, [enabled, xtermRef]);

  const scrollToStickyCommand = useCallback(() => {
    const term = xtermRef.current?.terminal;
    const cmd = stickyState?.command;
    if (!term || !cmd || cmd.disposed || cmd.commandStartMarker.isDisposed) return;

    const line = cmd.commandStartMarker.line;
    if (line >= 0) {
      term.scrollToLine(line);
      term.focus();
    }
  }, [stickyState, xtermRef]);

  return {
    stickyCommand: stickyState?.command ?? null,
    stickyStatus: stickyState?.status ?? null,
    stickyDuration: stickyState?.duration,
    scrollToStickyCommand,
  };
}
