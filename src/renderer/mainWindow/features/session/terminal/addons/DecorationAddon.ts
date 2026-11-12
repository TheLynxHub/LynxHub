import {IDecoration, IDisposable, ITerminalAddon, Terminal} from '@xterm/xterm';

import CommandDetectionStore from '../commandDetection/CommandDetectionStore';
import TerminalCommand from '../commandDetection/TerminalCommand';
import ShellIntegrationAddon from './ShellIntegrationAddon';

/**
 * xterm.js addon that renders gutter decorations and status indicators for executed commands.
 * Connects command lifecycle events to xterm.registerDecoration.
 */
export class DecorationAddon implements ITerminalAddon {
  private terminal?: Terminal;
  private disposables: IDisposable[] = [];
  private decorations = new Map<string, IDecoration>();
  public readonly commandStore: CommandDetectionStore;

  constructor(shellIntegration: ShellIntegrationAddon) {
    this.commandStore = new CommandDetectionStore(shellIntegration);
  }

  public activate(terminal: Terminal): void {
    this.terminal = terminal;
    this.commandStore.setTerminal(terminal);

    // Register decoration when a command begins executing
    this.disposables.push(
      this.commandStore.onCommandExecuted(command => {
        this.registerCommandDecoration(command);
      }),
    );

    // Ensure decoration is present/updated when command finishes
    this.disposables.push(
      this.commandStore.onCommandFinished(command => {
        if (!this.decorations.has(command.id)) {
          this.registerCommandDecoration(command);
        }
      }),
    );

    // Prune decorations when commands are cleared or removed
    this.disposables.push(
      this.commandStore.onCommandsChanged(commands => {
        const activeIds = new Set(commands.map(c => c.id));
        for (const [id, decoration] of this.decorations.entries()) {
          if (!activeIds.has(id)) {
            try {
              decoration.dispose();
            } catch {
              // Ignore already disposed decoration
            }
            this.decorations.delete(id);
          }
        }
      }),
    );

    // Listen to CSI 2 J / 3 J (Erase in Display) to clear decorations on screen wipe
    this.disposables.push(
      terminal.parser.registerCsiHandler({final: 'J'}, params => {
        const param = Array.isArray(params[0]) ? params[0][0] : params[0];
        if (param === 2 || param === 3) {
          this.commandStore.clear();
        }
        return false;
      }),
    );
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables = [];

    for (const decoration of this.decorations.values()) {
      try {
        decoration.dispose();
      } catch {
        // Decoration marker might already be disposed
      }
    }
    this.decorations.clear();
    this.commandStore.dispose();
    this.terminal = undefined;
  }

  private registerCommandDecoration(command: TerminalCommand): void {
    if (!this.terminal || this.decorations.has(command.id)) return;
    const marker = command.commandStartMarker;
    if (marker.isDisposed) return;

    const decoration = this.terminal.registerDecoration({
      marker,
      width: 1,
      height: 1,
      x: 0,
      anchor: 'left',
    });

    if (!decoration) return;

    this.decorations.set(command.id, decoration);

    const onRenderDisposable = decoration.onRender(element => {
      this.renderDecorationElement(element, command);
    });

    const onDisposeDisposable = decoration.onDispose(() => {
      onRenderDisposable.dispose();
      this.decorations.delete(command.id);
    });

    const onStatusDisposable = command.onStatusChange(() => {
      if (decoration.element) {
        this.renderDecorationElement(decoration.element, command);
      }
    });

    this.disposables.push(onDisposeDisposable);
    this.disposables.push(onStatusDisposable);
  }

  private renderDecorationElement(element: HTMLElement, command: TerminalCommand): void {
    element.style.overflow = 'visible';
    element.style.pointerEvents = 'auto';

    let markerEl = element.querySelector<HTMLDivElement>('.lynx-terminal-gutter-marker');
    if (!markerEl) {
      markerEl = document.createElement('div');
      markerEl.className = 'lynx-terminal-gutter-marker group flex items-center justify-center';
      element.appendChild(markerEl);
    }

    markerEl.style.position = 'absolute';
    markerEl.style.left = '-15px';
    markerEl.style.top = '50%';
    markerEl.style.transform = 'translateY(-50%)';
    markerEl.style.width = '14px';
    markerEl.style.height = '14px';
    markerEl.style.cursor = 'pointer';
    markerEl.dataset.commandId = command.id;

    this.applyStatusVisual(markerEl, command);
  }

  private applyStatusVisual(markerEl: HTMLDivElement, command: TerminalCommand): void {
    markerEl.innerHTML = '';

    const dot = document.createElement('div');

    switch (command.status) {
      case 'running': {
        markerEl.title = `Running: ${command.command || 'command'}`;
        dot.className = 'w-2.5 h-2.5 rounded-full border-2 border-accent bg-accent/20 animate-pulse';
        break;
      }
      case 'success': {
        const durationText = command.duration !== undefined ? ` (${command.duration}ms)` : '';
        markerEl.title = `Success${durationText}: ${command.command || 'command'}`;
        dot.className =
          'w-2 h-2 rounded-full bg-success shadow-xs shadow-success/40 transition-transform group-hover:scale-125';
        break;
      }
      case 'failed': {
        const codeText = command.exitCode !== undefined ? ` (exit ${command.exitCode})` : '';
        const durationText = command.duration !== undefined ? ` [${command.duration}ms]` : '';
        markerEl.title = `Failed${codeText}${durationText}: ${command.command || 'command'}`;
        dot.className =
          'w-2 h-2 rounded-full bg-danger shadow-xs shadow-danger/40 transition-transform group-hover:scale-125';
        break;
      }
      case 'cancelled': {
        markerEl.title = `Cancelled: ${command.command || 'aborted'}`;
        dot.className =
          'w-2 h-2 rounded-full border-2 border-foreground/50 bg-foreground/20 shadow-xs ' +
          'transition-transform group-hover:scale-125';
        break;
      }
      default:
        break;
    }

    markerEl.appendChild(dot);
  }
}

export default DecorationAddon;
