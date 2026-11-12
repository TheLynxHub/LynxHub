import {XTermAPI} from '@lynx/components/XTermCore';
import AddBreadcrumb_Renderer from '@lynx_shared/sentry/Breadcrumbs';
import {IDisposable, Terminal} from '@xterm/xterm';
import {RefObject, useCallback, useEffect, useState} from 'react';

import TerminalCommand from '../commandDetection/TerminalCommand';

export interface CommandNavigationState {
  canScrollPrev: boolean;
  canScrollNext: boolean;
  canSelectOutput: boolean;
}

const INITIAL_NAV_STATE: CommandNavigationState = {
  canScrollPrev: false,
  canScrollNext: false,
  canSelectOutput: false,
};

function getSortedCommands(api: XTermAPI | null): TerminalCommand[] {
  const store = api?.commandDetectionStore;
  if (!store) return [];

  return store
    .getCommands()
    .filter(cmd => !cmd.disposed && !cmd.commandStartMarker.isDisposed && cmd.commandStartMarker.line >= 0)
    .sort((a, b) => a.commandStartMarker.line - b.commandStartMarker.line);
}

function findCurrentCommand(term: Terminal, commands: TerminalCommand[]): TerminalCommand | undefined {
  if (commands.length === 0) return undefined;

  const {viewportY, baseY} = term.buffer.active;
  const viewportBottom = viewportY + term.rows - 1;
  const hasOutput = (cmd: TerminalCommand) => Boolean(cmd.getOutputRange(term));

  // Exact top-of-viewport match (e.g. immediately after jumping to a command)
  const exactMatch = commands.find(cmd => cmd.commandStartMarker.line === viewportY);
  if (exactMatch) return exactMatch;

  // At the bottom of the buffer, prefer the most recent command with output
  if (viewportY >= baseY) {
    for (let i = commands.length - 1; i >= 0; i -= 1) {
      if (hasOutput(commands[i])) return commands[i];
    }
    return commands[commands.length - 1];
  }

  // Scrolled into a command's execution/output range
  for (const cmd of commands) {
    const range = cmd.getOutputRange(term);
    const cmdEnd = range?.endLine ?? cmd.endMarker?.line ?? cmd.commandStartMarker.line;
    if (cmd.commandStartMarker.line <= viewportY && cmdEnd >= viewportY) {
      return cmd;
    }
  }

  // First command starting inside the visible viewport
  const firstVisible = commands.find(
    cmd => cmd.commandStartMarker.line > viewportY && cmd.commandStartMarker.line <= viewportBottom && hasOutput(cmd),
  );
  if (firstVisible) return firstVisible;

  // Fallback to closest preceding command
  for (let i = commands.length - 1; i >= 0; i -= 1) {
    if (commands[i].commandStartMarker.line <= viewportY) return commands[i];
  }

  return commands[0];
}

function computeNavState(api: XTermAPI | null): CommandNavigationState {
  const term = api?.terminal;
  if (!term) return INITIAL_NAV_STATE;

  const commands = getSortedCommands(api);
  if (commands.length === 0) return INITIAL_NAV_STATE;

  const {viewportY, baseY} = term.buffer.active;
  const canScrollPrev = commands.some(cmd => cmd.commandStartMarker.line < viewportY);
  const canScrollNext = viewportY < baseY && commands.some(cmd => cmd.commandStartMarker.line > viewportY);
  const currentCmd = findCurrentCommand(term, commands);
  const canSelectOutput = Boolean(currentCmd?.getOutputRange(term));

  return {canScrollPrev, canScrollNext, canSelectOutput};
}

/**
 * Provides command prompt navigation (previous/next) and current command output selection
 * backed by ShellIntegration command markers.
 */
export function useTerminalCommandNavigation(xtermRef: RefObject<XTermAPI | null>, options?: {trackState?: boolean}) {
  const trackState = options?.trackState ?? false;
  const [navState, setNavState] = useState<CommandNavigationState>(INITIAL_NAV_STATE);

  useEffect(() => {
    if (!trackState) return;

    const disposables: IDisposable[] = [];
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let attached = false;

    const updateState = () => {
      const next = computeNavState(xtermRef.current);
      setNavState(prev => {
        if (
          prev.canScrollPrev === next.canScrollPrev &&
          prev.canScrollNext === next.canScrollNext &&
          prev.canSelectOutput === next.canSelectOutput
        ) {
          return prev;
        }
        return next;
      });
    };

    const tryAttach = (): boolean => {
      if (attached) return true;
      const api = xtermRef.current;
      const term = api?.terminal;
      if (!api || !term) return false;

      attached = true;
      updateState();

      disposables.push(term.onScroll(updateState));
      disposables.push(term.onWriteParsed(updateState));
      if (api.commandDetectionStore) {
        disposables.push(api.commandDetectionStore.onCommandsChanged(updateState));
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
  }, [trackState, xtermRef]);

  const scrollToPreviousCommand = useCallback((): boolean => {
    const api = xtermRef.current;
    const term = api?.terminal;
    if (!term) return false;

    const commands = getSortedCommands(api);
    const viewportY = term.buffer.active.viewportY;

    for (let i = commands.length - 1; i >= 0; i -= 1) {
      const targetLine = commands[i].commandStartMarker.line;
      if (targetLine < viewportY) {
        AddBreadcrumb_Renderer('Terminal: Scroll to previous command');
        term.scrollToLine(targetLine);
        return true;
      }
    }

    return false;
  }, [xtermRef]);

  const scrollToNextCommand = useCallback((): boolean => {
    const api = xtermRef.current;
    const term = api?.terminal;
    if (!term) return false;

    const {viewportY, baseY} = term.buffer.active;
    if (viewportY >= baseY) return false;

    const commands = getSortedCommands(api);
    for (const cmd of commands) {
      const targetLine = cmd.commandStartMarker.line;
      if (targetLine > viewportY) {
        AddBreadcrumb_Renderer('Terminal: Scroll to next command');
        term.scrollToLine(targetLine);
        return true;
      }
    }

    return false;
  }, [xtermRef]);

  const selectCurrentCommandOutput = useCallback((): boolean => {
    const api = xtermRef.current;
    const term = api?.terminal;
    if (!term) return false;

    const commands = getSortedCommands(api);
    const currentCmd = findCurrentCommand(term, commands);
    const range = currentCmd?.getOutputRange(term);
    if (!range) return false;

    AddBreadcrumb_Renderer('Terminal: Select current command output');
    term.selectLines(range.startLine, range.endLine);
    return true;
  }, [xtermRef]);

  return {
    ...navState,
    scrollToPreviousCommand,
    scrollToNextCommand,
    selectCurrentCommandOutput,
  };
}
