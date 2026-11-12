import {IDisposable, ITerminalAddon, Terminal} from '@xterm/xterm';

export type EventListener<T> = (data: T) => void;

/**
 * Lightweight event emitter for shell integration events adhering to xterm IDisposable.
 */
export class ShellIntegrationEvent<T> {
  private listeners: EventListener<T>[] = [];

  public event = (listener: EventListener<T>): IDisposable => {
    this.listeners.push(listener);
    return {
      dispose: () => {
        const index = this.listeners.indexOf(listener);
        if (index !== -1) {
          this.listeners.splice(index, 1);
        }
      },
    };
  };

  public fire(data: T): void {
    for (const listener of this.listeners) {
      try {
        listener(data);
      } catch (err) {
        console.error('[ShellIntegration] Listener error:', err);
      }
    }
  }

  public dispose(): void {
    this.listeners = [];
  }
}

export interface CommandExecutedEvent {
  command: string;
}

export interface CommandFinishedEvent {
  exitCode?: number;
  duration: number;
}

/**
 * Sanitizes CWD strings reported via OSC 633;P;Cwd=... sequences.
 */
function sanitizeCwd(rawPath: string): string {
  let cwd = rawPath.replace(/[\r\n\0]/g, '').trim();
  if (!cwd) return '';

  // Strip PowerShell FileSystem provider prefix if present
  const psPrefix = 'Microsoft.PowerShell.Core\\FileSystem::';
  if (cwd.startsWith(psPrefix)) {
    cwd = cwd.slice(psPrefix.length);
  }

  // Handle file:// URIs (e.g., file:///C:/Users/... or file://host/path)
  if (cwd.startsWith('file://')) {
    try {
      const url = new URL(cwd);
      cwd = decodeURIComponent(url.pathname);
      if (/^\/[a-zA-Z]:/.test(cwd)) {
        cwd = cwd.slice(1);
      }
    } catch {
      cwd = cwd.replace(/^file:\/\//, '');
    }
  }

  // Strip trailing slashes except for root paths ('/' or 'C:\' / 'C:/')
  if (cwd.length > 1 && !/^[a-zA-Z]:[\\/]$/.test(cwd)) {
    cwd = cwd.replace(/[\\/]+$/, '');
  }

  return cwd;
}

/**
 * xterm.js addon that parses OSC 633 (VS Code) and OSC 133 (FinalTerm) sequences.
 * Provides typed lifecycle events for shell prompt, command start/execution/finish, and CWD.
 */
export class ShellIntegrationAddon implements ITerminalAddon {
  private disposables: IDisposable[] = [];
  private terminal?: Terminal;

  private currentCommandLine = '';
  private currentCommandStartTime = 0;
  private currentCwd = '';
  private isExecuting = false;

  private readonly _onPromptStart = new ShellIntegrationEvent<void>();
  private readonly _onCommandStart = new ShellIntegrationEvent<void>();
  private readonly _onCommandExecuted = new ShellIntegrationEvent<CommandExecutedEvent>();
  private readonly _onCommandFinished = new ShellIntegrationEvent<CommandFinishedEvent>();
  private readonly _onCwdChange = new ShellIntegrationEvent<string>();

  public readonly onPromptStart = this._onPromptStart.event;
  public readonly onCommandStart = this._onCommandStart.event;
  public readonly onCommandExecuted = this._onCommandExecuted.event;
  public readonly onCommandFinished = this._onCommandFinished.event;
  public readonly onCwdChange = this._onCwdChange.event;

  public get term(): Terminal | undefined {
    return this.terminal;
  }

  public get cwd(): string {
    return this.currentCwd;
  }

  public get commandLine(): string {
    return this.currentCommandLine;
  }

  public get executing(): boolean {
    return this.isExecuting;
  }

  public activate(terminal: Terminal): void {
    this.terminal = terminal;

    const handler = (data: string) => this.handleOsc(data);
    this.disposables.push(terminal.parser.registerOscHandler(633, handler));
    this.disposables.push(terminal.parser.registerOscHandler(133, handler));
  }

  public dispose(): void {
    for (const disposable of this.disposables) {
      disposable.dispose();
    }
    this.disposables = [];
    this.terminal = undefined;

    this._onPromptStart.dispose();
    this._onCommandStart.dispose();
    this._onCommandExecuted.dispose();
    this._onCommandFinished.dispose();
    this._onCwdChange.dispose();
  }

  /**
   * Parses OSC 633 and 133 sequence payloads.
   */
  private handleOsc(data: string): boolean {
    if (!data) return true;

    const firstSemi = data.indexOf(';');
    const type = firstSemi === -1 ? data : data.slice(0, firstSemi);
    const rest = firstSemi === -1 ? '' : data.slice(firstSemi + 1);

    switch (type) {
      case 'A': {
        // PromptStart
        console.log('[ShellIntegration] Prompt Start');
        this._onPromptStart.fire();
        break;
      }

      case 'B': {
        // CommandStart: prompt finished, cursor at input position (idle, waiting for input)
        this.isExecuting = false;
        console.log('[ShellIntegration] Command Start (Idle, waiting for input)');
        this._onCommandStart.fire();
        break;
      }

      case 'C': {
        // CommandExecuted: user pressed Enter, command execution started
        this.isExecuting = true;
        if (!this.currentCommandStartTime) {
          this.currentCommandStartTime = Date.now();
        }
        const command = this.currentCommandLine;
        console.log('[ShellIntegration] Command Executed:', command || '(empty)');
        this._onCommandExecuted.fire({command});
        break;
      }

      case 'D': {
        // CommandFinished: exit code provided or empty if cancelled/empty enter
        const duration = this.currentCommandStartTime ? Date.now() - this.currentCommandStartTime : 0;
        const exitCode = rest !== '' ? parseInt(rest, 10) : undefined;
        this.isExecuting = false;

        console.log(
          `[ShellIntegration] Command Finished (Exit Code: ${exitCode ?? 'undefined'})`,
          duration ? `[${duration}ms]` : '',
        );

        this._onCommandFinished.fire({exitCode, duration});
        this.currentCommandLine = '';
        this.currentCommandStartTime = 0;
        break;
      }

      case 'E': {
        // CommandLine: raw command string reported by the shell
        // Parameter format: <CommandLine>[;<Nonce>]
        this.currentCommandLine = rest;
        this.currentCommandStartTime = Date.now();
        break;
      }

      case 'P': {
        // Property: Cwd=<path>, HasRichCommandDetection=True, etc.
        if (rest.startsWith('Cwd=')) {
          const newCwd = sanitizeCwd(rest.slice(4));
          if (newCwd && newCwd !== this.currentCwd) {
            this.currentCwd = newCwd;
            console.log('[ShellIntegration] CWD Updated:', newCwd);
            this._onCwdChange.fire(newCwd);
          }
        }
        break;
      }

      default:
        break;
    }

    return true;
  }
}

export default ShellIntegrationAddon;
