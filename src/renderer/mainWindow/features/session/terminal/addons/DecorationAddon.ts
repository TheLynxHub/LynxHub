import {IDecoration, IDisposable, ITerminalAddon, Terminal} from '@xterm/xterm';

import CommandDetectionStore from '../commandDetection/CommandDetectionStore';
import TerminalCommand from '../commandDetection/TerminalCommand';
import ShellIntegrationAddon, {ShellIntegrationEvent} from './ShellIntegrationAddon';

export interface CommandDecorationClickEvent {
  command: TerminalCommand;
  element: HTMLElement;
  rect: DOMRect;
}

/**
 * xterm.js addon that renders gutter decorations and status indicators for executed commands.
 * Connects command lifecycle events to xterm.registerDecoration.
 */
export class DecorationAddon implements ITerminalAddon {
  private terminal?: Terminal;
  private disposables: IDisposable[] = [];
  private decorations = new Map<string, IDecoration>();
  private enabled: boolean;
  public readonly commandStore: CommandDetectionStore;

  private readonly _onCommandClick = new ShellIntegrationEvent<CommandDecorationClickEvent>();
  public readonly onCommandClick = this._onCommandClick.event;

  constructor(shellIntegration: ShellIntegrationAddon, enabled = true) {
    this.enabled = enabled;
    this.commandStore = new CommandDetectionStore(shellIntegration);
  }

  public setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;

    if (!enabled) {
      this.clearDecorations();
      return;
    }

    for (const command of this.commandStore.getCommands()) {
      if (command.status !== 'idle') {
        this.registerCommandDecoration(command);
      }
    }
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

    this.clearDecorations();
    this.commandStore.dispose();
    this._onCommandClick.dispose();
    this.terminal = undefined;
  }

  private clearDecorations(): void {
    for (const decoration of this.decorations.values()) {
      try {
        decoration.dispose();
      } catch {
        // Decoration marker might already be disposed
      }
    }
    this.decorations.clear();
  }

  private registerCommandDecoration(command: TerminalCommand): void {
    if (!this.enabled || !this.terminal || this.decorations.has(command.id)) return;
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

    const onStatusDisposable = command.onStatusChange(() => {
      if (decoration.element) {
        this.renderDecorationElement(decoration.element, command);
      }
    });

    const onDisposeDisposable = decoration.onDispose(() => {
      onRenderDisposable.dispose();
      onStatusDisposable.dispose();
      this.decorations.delete(command.id);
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
      markerEl.className = 'lynx-terminal-gutter-marker';
      markerEl.setAttribute('role', 'button');
      markerEl.tabIndex = 0;

      const emitClick = (event: Event) => {
        event.stopPropagation();
        this._onCommandClick.fire({
          command,
          element: markerEl!,
          rect: markerEl!.getBoundingClientRect(),
        });
      };

      markerEl.addEventListener('click', emitClick);
      markerEl.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          emitClick(event);
        }
      });

      element.appendChild(markerEl);
    }

    const statusTitle = this.getStatusTitle(command);
    markerEl.dataset.commandId = command.id;
    markerEl.title = statusTitle;
    markerEl.setAttribute('aria-label', statusTitle);

    // Avoid recreating DOM nodes on repeated xterm renders so CSS animations stay smooth
    if (markerEl.dataset.status === command.status) return;
    markerEl.dataset.status = command.status;

    this.applyStatusVisual(markerEl, command);
  }

  private getStatusTitle(command: TerminalCommand): string {
    const label = command.command || 'command';
    const durationText = command.duration !== undefined ? ` (${this.formatDuration(command.duration)})` : '';

    switch (command.status) {
      case 'running':
        return `Running: ${label}`;
      case 'success':
        return `Success${durationText}: ${label}`;
      case 'failed': {
        const codeText = command.exitCode !== undefined ? ` [exit ${command.exitCode}]` : '';
        return `Failed${codeText}${durationText}: ${label}`;
      }
      case 'cancelled':
        return `Cancelled: ${command.command || 'aborted'}`;
      default:
        return label;
    }
  }

  private formatDuration(ms: number): string {
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
  }

  private applyStatusVisual(markerEl: HTMLDivElement, command: TerminalCommand): void {
    markerEl.replaceChildren();

    const dot = document.createElement('div');
    dot.className = `lynx-term-dot lynx-term-dot--${command.status}`;

    if (command.status === 'running') {
      dot.appendChild(this.createRunningSpinner());
    } else if (command.status === 'success' || command.status === 'failed' || command.status === 'cancelled') {
      const core = document.createElement('span');
      core.className = 'lynx-term-dot-core';
      dot.appendChild(core);
    }

    markerEl.appendChild(dot);
  }

  private createRunningSpinner(): SVGSVGElement {
    const svgNs = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNs, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'lynx-term-dot-spinner');

    const track = document.createElementNS(svgNs, 'circle');
    track.setAttribute('cx', '8');
    track.setAttribute('cy', '8');
    track.setAttribute('r', '5.5');
    track.setAttribute('stroke', 'currentColor');
    track.setAttribute('stroke-opacity', '0.22');
    track.setAttribute('stroke-width', '1.8');

    const arc = document.createElementNS(svgNs, 'circle');
    arc.setAttribute('cx', '8');
    arc.setAttribute('cy', '8');
    arc.setAttribute('r', '5.5');
    arc.setAttribute('stroke', 'currentColor');
    arc.setAttribute('stroke-width', '1.9');
    arc.setAttribute('stroke-linecap', 'round');
    arc.setAttribute('stroke-dasharray', '14 22');
    arc.setAttribute('class', 'lynx-term-dot-arc');

    const core = document.createElementNS(svgNs, 'circle');
    core.setAttribute('cx', '8');
    core.setAttribute('cy', '8');
    core.setAttribute('r', '1.6');
    core.setAttribute('fill', 'currentColor');
    core.setAttribute('class', 'lynx-term-dot-pulse');

    svg.append(track, arc, core);
    return svg;
  }
}

export default DecorationAddon;
