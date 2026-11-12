import {IDisposable, Terminal} from '@xterm/xterm';

import ShellIntegrationAddon, {
  CommandExecutedEvent,
  CommandFinishedEvent,
  ShellIntegrationEvent,
} from '../addons/ShellIntegrationAddon';
import TerminalCommand from './TerminalCommand';

let commandCounter = 0;

/**
 * Manages the lifecycle of detected terminal commands for an active session.
 * Coordinates between ShellIntegrationAddon OSC events and xterm buffer markers.
 */
export class CommandDetectionStore implements IDisposable {
  private terminal?: Terminal;
  private disposables: IDisposable[] = [];
  private commands: TerminalCommand[] = [];
  private currentCommand: TerminalCommand | null = null;
  private lastExecutedCommand: TerminalCommand | null = null;
  private lastInterruptTime = 0;
  private isDisposed = false;

  private readonly _onCommandExecuted = new ShellIntegrationEvent<TerminalCommand>();
  private readonly _onCommandFinished = new ShellIntegrationEvent<TerminalCommand>();
  private readonly _onCommandsChanged = new ShellIntegrationEvent<TerminalCommand[]>();

  public readonly onCommandExecuted = this._onCommandExecuted.event;
  public readonly onCommandFinished = this._onCommandFinished.event;
  public readonly onCommandsChanged = this._onCommandsChanged.event;

  constructor(private shellIntegration: ShellIntegrationAddon) {
    this.disposables.push(this.shellIntegration.onCommandStart(() => this.handleCommandStart()));
    this.disposables.push(this.shellIntegration.onCommandExecuted(e => this.handleCommandExecuted(e)));
    this.disposables.push(this.shellIntegration.onCommandFinished(e => this.handleCommandFinished(e)));
  }

  public setTerminal(terminal: Terminal): void {
    this.terminal = terminal;
  }

  public notifyInterrupt(): void {
    if (this.currentCommand && this.currentCommand.status === 'running') {
      this.lastInterruptTime = Date.now();
    }
  }

  public getCommands(): TerminalCommand[] {
    this.pruneDisposed();
    return [...this.commands];
  }

  public getLastCommand(): TerminalCommand | undefined {
    return this.lastExecutedCommand || this.commands[this.commands.length - 1];
  }

  public getCommandById(id: string): TerminalCommand | undefined {
    return this.commands.find(cmd => cmd.id === id);
  }

  public clear(): void {
    for (const cmd of this.commands) {
      cmd.dispose();
    }
    this.commands = [];
    if (this.currentCommand) {
      this.currentCommand.dispose();
      this.currentCommand = null;
    }
    this.lastExecutedCommand = null;
    this._onCommandsChanged.fire([]);
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables = [];
    this.clear();
    this._onCommandExecuted.dispose();
    this._onCommandFinished.dispose();
    this._onCommandsChanged.dispose();
    this.terminal = undefined;
  }

  private handleCommandStart(): void {
    if (!this.terminal || this.isDisposed) return;

    // If previous command was idle (prompt drawn, but user hit Enter on empty or Ctrl+C before executing),
    // dispose it so we don't hold empty ghost commands.
    if (this.currentCommand && this.currentCommand.status === 'idle') {
      this.currentCommand.dispose();
      this.currentCommand = null;
    }

    const marker = this.terminal.registerMarker(0);
    const markerLine = marker.line;

    // If cursor moved backwards or screen was cleared, prune stale commands at or below this line
    if (this.commands.length > 0) {
      const staleCommands = this.commands.filter(
        cmd => cmd.commandStartMarker.isDisposed || cmd.commandStartMarker.line >= markerLine,
      );
      for (const cmd of staleCommands) {
        this.removeCommand(cmd.id);
      }
    }

    const commandId = `cmd_${Date.now()}_${++commandCounter}`;
    const command = new TerminalCommand({id: commandId, commandStartMarker: marker});

    marker.onDispose(() => {
      this.removeCommand(command.id);
    });

    this.currentCommand = command;
  }

  private handleCommandExecuted(event: CommandExecutedEvent): void {
    if (!this.terminal || this.isDisposed) return;

    this.lastInterruptTime = 0;

    if (!this.currentCommand || this.currentCommand.commandStartMarker.isDisposed) {
      const marker = this.terminal.registerMarker(0);
      const commandId = `cmd_${Date.now()}_${++commandCounter}`;
      this.currentCommand = new TerminalCommand({id: commandId, commandStartMarker: marker});
      marker.onDispose(() => {
        this.removeCommand(commandId);
      });
    }

    const executedMarker = this.terminal.registerMarker(0);
    this.currentCommand.setExecuting(event.command, executedMarker);

    if (!this.commands.includes(this.currentCommand)) {
      this.commands.push(this.currentCommand);
    }

    this._onCommandExecuted.fire(this.currentCommand);
    this._onCommandsChanged.fire(this.getCommands());
  }

  private handleCommandFinished(event: CommandFinishedEvent): void {
    if (!this.terminal || this.isDisposed) return;

    if (this.currentCommand) {
      const cmdName = this.currentCommand.command.trim().toLowerCase();
      const isClearCommand = cmdName === 'clear' || cmdName === 'cls' || cmdName === 'clear-host';

      const endMarker = this.terminal.registerMarker(0);
      const endedAtLineStart = this.terminal.buffer.active.cursorX === 0;
      const isInterruptedRecently = this.lastInterruptTime > 0 && Date.now() - this.lastInterruptTime < 2000;
      this.lastInterruptTime = 0;

      const isCancelExitCode =
        event.exitCode === undefined ||
        event.exitCode === 130 ||
        event.exitCode === -1073741510 ||
        event.exitCode === 3221225786;

      const effectiveExitCode = isInterruptedRecently || isCancelExitCode ? undefined : event.exitCode;
      this.currentCommand.setFinished(effectiveExitCode, endMarker, event.duration, endedAtLineStart);
      this.lastExecutedCommand = this.currentCommand;

      // Ensure the command is in this.commands list (e.g. when cancelled without being executed)
      if (!this.commands.includes(this.currentCommand)) {
        this.commands.push(this.currentCommand);
      }

      this._onCommandFinished.fire(this.currentCommand);

      if (isClearCommand) {
        this.clear();
      }

      this.currentCommand = null;
      this._onCommandsChanged.fire(this.getCommands());
    }
  }

  private removeCommand(id: string): void {
    const index = this.commands.findIndex(cmd => cmd.id === id);
    if (index !== -1) {
      const [removed] = this.commands.splice(index, 1);
      removed.dispose();
      this._onCommandsChanged.fire(this.getCommands());
    }
  }

  private pruneDisposed(): void {
    const initialLen = this.commands.length;
    this.commands = this.commands.filter(cmd => !cmd.commandStartMarker.isDisposed);
    if (this.commands.length !== initialLen) {
      this._onCommandsChanged.fire(this.commands);
    }
  }
}

export default CommandDetectionStore;
