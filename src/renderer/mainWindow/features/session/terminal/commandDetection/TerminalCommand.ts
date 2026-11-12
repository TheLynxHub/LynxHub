import {IDisposable, IMarker, Terminal} from '@xterm/xterm';

import {ShellIntegrationEvent} from '../addons/ShellIntegrationAddon';

export type CommandStatus = 'idle' | 'running' | 'success' | 'failed' | 'cancelled';

export interface TerminalCommandOptions {
  id: string;
  commandStartMarker: IMarker;
}

/**
 * Represents an isolated command execution within the terminal buffer.
 * Tracks buffer markers for prompt/command start, execution, finish, exit code, and duration.
 */
export class TerminalCommand implements IDisposable {
  public readonly id: string;
  public command = '';
  public readonly commandStartMarker: IMarker;
  public executedMarker?: IMarker;
  public endMarker?: IMarker;
  public startTime?: number;
  public endTime?: number;
  public duration?: number;
  public exitCode?: number;
  public status: CommandStatus = 'idle';

  private readonly _onStatusChange = new ShellIntegrationEvent<CommandStatus>();
  public readonly onStatusChange = this._onStatusChange.event;

  private endedAtLineStart = false;
  private isDisposed = false;

  public get disposed(): boolean {
    return this.isDisposed;
  }

  constructor(options: TerminalCommandOptions) {
    this.id = options.id;
    this.commandStartMarker = options.commandStartMarker;
  }

  public setExecuting(command: string, executedMarker?: IMarker): void {
    if (this.isDisposed) return;
    this.command = command;
    this.executedMarker = executedMarker;
    this.startTime = Date.now();
    this.status = 'running';
    this._onStatusChange.fire(this.status);
  }

  public setFinished(exitCode?: number, endMarker?: IMarker, duration?: number, endedAtLineStart = false): void {
    if (this.isDisposed) return;
    this.endTime = Date.now();
    this.endMarker = endMarker;
    this.endedAtLineStart = endedAtLineStart;
    this.duration = duration ?? (this.startTime ? this.endTime - this.startTime : 0);
    this.exitCode = exitCode;

    if (exitCode === undefined) {
      this.status = 'cancelled';
    } else if (exitCode === 0) {
      this.status = 'success';
    } else {
      this.status = 'failed';
    }

    this._onStatusChange.fire(this.status);
  }

  /**
   * Returns the inclusive 0-based active buffer line range for this command's output,
   * or undefined when the command has no selectable output.
   */
  public getOutputRange(terminal?: Terminal): {startLine: number; endLine: number} | undefined {
    if (!this.executedMarker || this.executedMarker.isDisposed) {
      return undefined;
    }
    const startLine = this.executedMarker.line;
    if (startLine < 0) return undefined;

    if (this.endMarker) {
      if (this.endMarker.isDisposed) return undefined;
      let endLine = this.endMarker.line;
      if (endLine < startLine) return undefined;

      // When command finished on the same line at column 0, nothing was printed before the next prompt
      if (endLine === startLine && this.endedAtLineStart) {
        return undefined;
      }

      // Exclude the prompt line at endLine if command produced output on earlier lines
      if (endLine > startLine) {
        endLine -= 1;
      }

      return {startLine, endLine};
    }

    if (this.status === 'running' && terminal) {
      const endLine = terminal.buffer.active.baseY + terminal.buffer.active.cursorY;
      if (endLine < startLine) return undefined;
      return {startLine, endLine};
    }

    return undefined;
  }

  /**
   * Slices active buffer lines between executedMarker and endMarker,
   * reassembling wrapped terminal lines and trimming trailing blank cells.
   */
  public getOutput(terminal: Terminal): string | undefined {
    if (!this.executedMarker || !this.endMarker || this.executedMarker.isDisposed || this.endMarker.isDisposed) {
      return undefined;
    }
    const startLine = this.executedMarker.line;
    const endLine = this.endMarker.line;
    if (startLine < 0 || endLine < startLine) return undefined;

    // When command finished on the same line at column 0, nothing was printed before the next prompt
    if (endLine === startLine && this.endedAtLineStart) {
      return '';
    }

    const range = this.getOutputRange();
    if (!range) return undefined;

    const buffer = terminal.buffer.active;
    const lines: string[] = [];

    for (let i = range.startLine; i <= range.endLine; i++) {
      const line = buffer.getLine(i);
      if (!line) continue;

      const lineText = line.translateToString(true);
      if (line.isWrapped && lines.length > 0) {
        lines[lines.length - 1] += lineText;
      } else {
        lines.push(lineText);
      }
    }

    return lines.join('\n').replace(/^\n+|\s+$/g, '');
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.commandStartMarker?.dispose();
    this.executedMarker?.dispose();
    this.endMarker?.dispose();
    this._onStatusChange.dispose();
  }
}

export default TerminalCommand;
