import fs from 'node:fs';
import path from 'node:path';

import {isWin, removeExtraEndings, terminalLineEnding} from '@lynx_common/utils';
import {ptyIpc} from '@lynx_main/ipc/pty';
import {determineShell} from '@lynx_main/utils';
import {app} from 'electron';
import pty from 'node-pty';
import treeKill from 'tree-kill';

import classHolder from './classHolder';

/**
 * Resolves the path to a bundled shell integration script.
 * Checks development and production candidate paths.
 */
function getShellIntegrationScriptPath(scriptName: string): string | undefined {
  const candidates = [
    path.join(app.getAppPath(), 'src', 'main', 'terminal', 'scripts', scriptName),
    path.join(__dirname, '..', 'terminal', 'scripts', scriptName),
    path.join(process.resourcesPath, 'resources', 'shellIntegration', scriptName),
    path.join(process.resourcesPath, 'shellIntegration', scriptName),
    path.join(app.getAppPath().replace('app.asar', 'app.asar.unpacked'), 'resources', 'shellIntegration', scriptName),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return undefined;
}

const BATCH_DURATION_MS = 16; // Aligned with 60 FPS frame budget
const BATCH_MAX_SIZE = 200 * 1024; // 200 KB max buffer size

/**
 * Buffers high-frequency PTY output chunks and flushes them in 16ms / 200KB batches
 * to reduce Electron IPC serialization and renderer overhead.
 */
export class DataBatcher {
  private data = '';
  private timeout: NodeJS.Timeout | null = null;

  constructor(private readonly onFlush: (data: string) => void) {}

  public write(chunk: string): void {
    if (this.data.length > 0 && this.data.length + chunk.length >= BATCH_MAX_SIZE) {
      this.flush();
    }

    this.data += chunk;

    if (this.data.length >= BATCH_MAX_SIZE) {
      this.flush();
      return;
    }

    if (!this.timeout) {
      this.timeout = setTimeout(() => this.flush(), BATCH_DURATION_MS);
    }
  }

  public flush(): void {
    if (this.timeout) {
      clearTimeout(this.timeout);
      this.timeout = null;
    }
    if (!this.data) return;

    const data = this.data;
    this.data = '';
    this.onFlush(data);
  }

  public dispose(): void {
    if (this.timeout) {
      clearTimeout(this.timeout);
      this.timeout = null;
    }
    this.data = '';
  }
}

/**
 * Manages pseudo-terminal (PTY) processes for different shells.
 * Handles spawning, resizing, data transmission, and cleanup of terminal sessions.
 */
export default class LynxTerminal {
  private isRunning: boolean;
  private isPausedAfterExit = false;
  private process: pty.IPty | undefined;
  private batcher: DataBatcher | undefined;

  public onData?: (data: string) => void;
  public id: string;

  constructor(id: string, dir?: string, sendDataToRenderer = false, cols = 150, rows = 150) {
    const {storageManager} = classHolder;
    this.id = id;

    const {useConpty, ipcThrottling = false} = storageManager.getData('terminal');

    // Validate directory - fall back to home if invalid or inaccessible
    let validatedDir: string = app.getPath('home');
    if (dir && dir.trim().length > 0) {
      try {
        fs.accessSync(dir, fs.constants.R_OK);
        validatedDir = path.resolve(dir);
      } catch {
        console.warn(`Directory ${dir} is not accessible, falling back to home directory`);
      }
    }

    const shell = determineShell();
    const args: string[] = [];
    const env: Record<string, string | undefined> = {
      ...process.env,
      LYNX_SHELL_INTEGRATION: '1',
    };

    const isPowerShell = shell.includes('pwsh') || shell.includes('powershell');
    const isBash = shell.includes('bash');
    const isZsh = shell.includes('zsh');

    if (isPowerShell) {
      const psScript = getShellIntegrationScriptPath('shellIntegration.ps1');
      if (psScript) {
        const escapedPath = psScript.replace(/'/g, "''");
        args.push('-noexit', '-command', `try { . '${escapedPath}' } catch {}`);
      }
    } else if (isBash) {
      const bashScript = getShellIntegrationScriptPath('shellIntegration-bash.sh');
      if (bashScript) {
        args.push('--init-file', bashScript);
      }
    } else if (isZsh) {
      const zshScript = getShellIntegrationScriptPath('shellIntegration.zsh');
      if (zshScript) {
        env.USER_ZDOTDIR = process.env.ZDOTDIR || process.env.HOME;
        env.ZDOTDIR = path.dirname(zshScript);
      }
    }

    this.process = pty.spawn(shell, args, {
      cwd: validatedDir,
      cols,
      rows,
      env,
      // 'auto' uses default behavior, 'yes' forces ConPTY on Windows
      useConpty: useConpty === 'auto' ? undefined : useConpty === 'yes',
    });

    this.isRunning = true;

    if (sendDataToRenderer && ipcThrottling) {
      this.batcher = new DataBatcher(batchedData => {
        if (!this.isRunning) return;
        ptyIpc.send.onData(this.id, batchedData);
        if (this.process) ptyIpc.send.onTitle(this.id, this.process.process);
      });
    }

    this.process.onData(data => {
      if (!this.isRunning) return;
      if (this.onData) {
        this.onData(data);
      } else if (sendDataToRenderer) {
        if (this.batcher) {
          this.batcher.write(data);
        } else {
          ptyIpc.send.onData(this.id, data);
          if (this.process) ptyIpc.send.onTitle(this.id, this.process.process);
        }
      }
    });

    this.process.onExit(({exitCode}) => {
      if (!this.isRunning) return;
      this.batcher?.flush();
      this.isRunning = false;
      this.process = undefined;

      const {pauseAfterExit = true} = classHolder.storageManager.getData('terminal');
      if (pauseAfterExit && exitCode !== 0 && (this.onData || sendDataToRenderer)) {
        this.isPausedAfterExit = true;
        const exitMessage =
          `\r\n\x1b[33mProcess completed with exit code ${exitCode}. ` + 'Press any key to close...\x1b[0m\r\n';
        if (this.onData) {
          this.onData(exitMessage);
        } else {
          ptyIpc.send.onData(this.id, exitMessage);
        }
        return;
      }

      ptyIpc.send.onExit(this.id);
    });
  }

  /**
   * Kills the active PTY process and its process tree, ignoring benign 'process not found' errors.
   */
  private killProcess(): void {
    if (!this.process) return;

    const pid = this.process.pid;

    try {
      this.process.kill();
    } catch (e) {
      console.warn('Failed to kill pty process:', e);
    }

    if (pid) {
      try {
        treeKill(pid, err => {
          if (err) {
            const isNotFound =
              (err as {code?: number | string}).code === 128 ||
              (err as {code?: number | string}).code === 'ESRCH' ||
              err.message?.toLowerCase().includes('not found') ||
              err.message?.toLowerCase().includes('no such process');
            if (!isNotFound) {
              console.warn('treeKill error:', err);
            }
          }
        });
      } catch (e) {
        console.warn('Failed to execute treeKill:', e);
      }
    }
  }

  /**
   * Asynchronously stops the terminal process.
   * Ensures the process is killed and resources are freed.
   */
  public async stopAsync(): Promise<void> {
    this.isPausedAfterExit = false;
    return new Promise<void>(resolve => {
      if (this.isRunning && this.process) {
        this.isRunning = false;
        this.batcher?.dispose();
        const {storageManager} = classHolder;
        const {autoExitSignalBeforeKill, sendYWithExit} = storageManager.getData('terminal');

        if (autoExitSignalBeforeKill) {
          this.write('\x03');
          if (sendYWithExit) {
            this.write('y' + terminalLineEnding);
          }
        }

        // Register exit handler BEFORE killing to avoid race condition
        this.process.onExit(() => {
          this.process = undefined;
          resolve();
        });

        if (autoExitSignalBeforeKill) {
          setTimeout(() => this.killProcess(), 200);
        } else {
          this.killProcess();
        }

        // Safety timeout in case onExit never fires (e.g. process already dead)
        setTimeout(() => {
          this.process = undefined;
          resolve();
        }, 5000);
      } else {
        resolve();
      }
    });
  }

  /**
   * Synchronously requests the terminal process to stop.
   * Note: Does not wait for the process to actually exit.
   */
  public stop(): void {
    this.isPausedAfterExit = false;
    if (this.isRunning && this.process) {
      this.isRunning = false;
      this.batcher?.dispose();
      const {storageManager} = classHolder;
      const {autoExitSignalBeforeKill, sendYWithExit} = storageManager.getData('terminal');

      if (autoExitSignalBeforeKill) {
        this.write('\x03');
        if (sendYWithExit) {
          this.write('y' + terminalLineEnding);
        }
      }

      // Register exit handler BEFORE killing to avoid race condition
      this.process.onExit(() => {
        this.process = undefined;
      });

      if (autoExitSignalBeforeKill) {
        setTimeout(() => this.killProcess(), 200);
      } else {
        this.killProcess();
      }
    }
  }

  /**
   * Resizes the PTY process window.
   * @param cols - Number of columns.
   * @param rows - Number of rows.
   */
  public resize(cols: number, rows: number): void {
    if (!this.isRunning || !this.process) return;
    if (!Number.isFinite(cols) || !Number.isFinite(rows) || cols <= 0 || rows <= 0) return;

    try {
      this.process.resize(Math.floor(cols), Math.floor(rows));
    } catch (e) {
      console.warn(`Failed to resize PTY ${this.id}:`, e);
    }
  }

  /**
   * Clears the terminal screen.
   * Sends clear commands appropriate for the OS and shell.
   */
  public clear(): void {
    if (!this.isRunning || !this.process) return;

    try {
      // Standard ANSI escape for clearing screen (or Ctrl+L equivalent)
      const clearEscape = isWin ? '\x1b' : '\x15';

      this.write(clearEscape);
      this.write(`clear${terminalLineEnding}`);
      this.write(clearEscape);

      this.process.clear();
    } catch (e) {
      console.warn(`Failed to clear PTY ${this.id}:`, e);
    }
  }

  /**
   * Writes data to the PTY process.
   * @param data - The data to write, either a string or an array of strings.
   */
  public write(data: string | string[]): void {
    if (this.isPausedAfterExit) {
      // Ignore terminal focus reporting sequences so focusing the pane does not close it
      if (data === '\x1b[I' || data === '\x1b[O') return;
      this.isPausedAfterExit = false;
      ptyIpc.send.onExit(this.id);
      return;
    }

    if (!this.isRunning || !this.process) return;

    try {
      if (Array.isArray(data)) {
        data.forEach(text => this.process?.write(removeExtraEndings(text, terminalLineEnding)));
      } else {
        this.process?.write(removeExtraEndings(data, terminalLineEnding));
      }
    } catch (e) {
      console.warn(`Failed to write to PTY ${this.id}:`, e);
    }
  }
}
