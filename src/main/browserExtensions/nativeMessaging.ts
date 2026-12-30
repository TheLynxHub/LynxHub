import {type ChildProcessWithoutNullStreams, execFile, spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {promisify} from 'node:util';

const execFileAsync = promisify(execFile);

/** Chrome native messaging host name grammar: dot-separated lowercase alphanumeric/underscore tokens. */
export const NATIVE_HOST_NAME_REGEX = /^[a-z0-9_]+(\.[a-z0-9_]+)*$/;
export const MAX_NATIVE_INCOMING_BYTES = 1024 * 1024; // 1 MiB (Chrome spec)
export const MAX_NATIVE_OUTGOING_BYTES = 64 * 1024 * 1024; // 64 MiB

const DEFAULT_SEND_TIMEOUT_MS = 30_000;

export interface NativeHostManifest {
  name: string;
  description?: string;
  path: string;
  type: string;
  allowed_origins: string[];
}

export interface ResolvedNativeHost {
  manifestPath: string;
  executablePath: string;
  manifest: NativeHostManifest;
}

interface ActiveNativePort {
  portId: string;
  extensionId: string;
  hostName: string;
  child: ChildProcessWithoutNullStreams | null;
  pendingMessages: unknown[];
  disconnected: boolean;
  onMessage: (message: unknown) => void;
  onDisconnect: (errorMessage?: string) => void;
}

export function isValidNativeHostName(hostName: unknown): hostName is string {
  return (
    typeof hostName === 'string' &&
    hostName.length > 0 &&
    hostName.length <= 255 &&
    NATIVE_HOST_NAME_REGEX.test(hostName)
  );
}

/**
 * Encodes a JSON-serializable payload with Chrome's 4-byte UInt32LE length prefix.
 */
export function encodeNativeMessage(message: unknown): Buffer {
  const json = JSON.stringify(message === undefined ? null : message);
  const payload = Buffer.from(json, 'utf8');
  if (payload.length > MAX_NATIVE_OUTGOING_BYTES) {
    throw new Error(`Native messaging payload exceeds maximum size of ${MAX_NATIVE_OUTGOING_BYTES} bytes.`);
  }
  const frame = Buffer.allocUnsafe(4 + payload.length);
  frame.writeUInt32LE(payload.length, 0);
  payload.copy(frame, 4);
  return frame;
}

/**
 * Incremental parser for Chrome's 4-byte UInt32LE length-prefixed JSON stdio stream.
 */
export class NativeMessageFrameParser {
  private buffer: Buffer = Buffer.alloc(0);
  private readonly onMessage: (message: unknown) => void;
  private readonly onError: (error: Error) => void;

  constructor(onMessage: (message: unknown) => void, onError: (error: Error) => void) {
    this.onMessage = onMessage;
    this.onError = onError;
  }

  public push(chunk: Buffer): void {
    if (!chunk || chunk.length === 0) return;
    this.buffer = this.buffer.length === 0 ? chunk : Buffer.concat([this.buffer, chunk]);

    while (this.buffer.length >= 4) {
      const messageLength = this.buffer.readUInt32LE(0);
      if (messageLength > MAX_NATIVE_INCOMING_BYTES) {
        this.buffer = Buffer.alloc(0);
        this.onError(new Error('Error when communicating with the native messaging host.'));
        return;
      }

      if (this.buffer.length < 4 + messageLength) {
        return;
      }

      const payloadBytes = this.buffer.subarray(4, 4 + messageLength);
      this.buffer = this.buffer.subarray(4 + messageLength);

      try {
        const parsed = JSON.parse(payloadBytes.toString('utf8'));
        this.onMessage(parsed);
      } catch {
        this.onError(new Error('Error when communicating with the native messaging host.'));
        return;
      }
    }
  }
}

function expandWindowsEnvVars(input: string): string {
  return input.replace(/%([^%]+)%/g, (match, name: string) => process.env[name] ?? match);
}

async function queryWindowsRegistryDefaultValue(keyPath: string): Promise<string | null> {
  try {
    const {stdout} = await execFileAsync('reg.exe', ['query', keyPath, '/ve'], {
      windowsHide: true,
      timeout: 5000,
    });
    const lines = stdout.split(/\r?\n/);
    for (const line of lines) {
      const match = /^\s*\(Default\)\s+REG_(?:EXPAND_)?SZ\s+(.+?)\s*$/i.exec(line);
      if (match && match[1]) {
        const rawPath = match[1].trim().replace(/^"(.*)"$/, '$1');
        return expandWindowsEnvVars(rawPath);
      }
    }
  } catch {
    // Registry key does not exist or is unreadable
  }
  return null;
}

async function locateNativeHostManifestPath(hostName: string): Promise<string | null> {
  if (process.platform === 'win32') {
    const regKeys = [
      `HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\${hostName}`,
      `HKLM\\Software\\Google\\Chrome\\NativeMessagingHosts\\${hostName}`,
      `HKCU\\Software\\Microsoft\\Edge\\NativeMessagingHosts\\${hostName}`,
      `HKLM\\Software\\Microsoft\\Edge\\NativeMessagingHosts\\${hostName}`,
      `HKLM\\Software\\WOW6432Node\\Google\\Chrome\\NativeMessagingHosts\\${hostName}`,
      `HKLM\\Software\\WOW6432Node\\Microsoft\\Edge\\NativeMessagingHosts\\${hostName}`,
    ];

    for (const key of regKeys) {
      const manifestPath = await queryWindowsRegistryDefaultValue(key);
      if (manifestPath && fs.existsSync(manifestPath)) {
        return manifestPath;
      }
    }
    return null;
  }

  const home = os.homedir();
  const candidates =
    process.platform === 'darwin'
      ? [
          path.join(home, 'Library/Application Support/Google/Chrome/NativeMessagingHosts', `${hostName}.json`),
          path.join(home, 'Library/Application Support/Microsoft Edge/NativeMessagingHosts', `${hostName}.json`),
          path.join(home, 'Library/Application Support/Chromium/NativeMessagingHosts', `${hostName}.json`),
          path.join('/Library/Google/Chrome/NativeMessagingHosts', `${hostName}.json`),
          path.join('/Library/Application Support/Microsoft/Edge/NativeMessagingHosts', `${hostName}.json`),
          path.join('/Library/Application Support/Chromium/NativeMessagingHosts', `${hostName}.json`),
        ]
      : [
          path.join(home, '.config/google-chrome/NativeMessagingHosts', `${hostName}.json`),
          path.join(home, '.config/microsoft-edge/NativeMessagingHosts', `${hostName}.json`),
          path.join(home, '.config/chromium/NativeMessagingHosts', `${hostName}.json`),
          path.join('/etc/opt/chrome/native-messaging-hosts', `${hostName}.json`),
          path.join('/etc/opt/edge/native-messaging-hosts', `${hostName}.json`),
          path.join('/etc/chromium/native-messaging-hosts', `${hostName}.json`),
        ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Validates a parsed native host manifest against Chrome's security rules (name, stdio type, allowed_origins).
 */
export function validateNativeHostManifest(
  manifest: unknown,
  manifestPath: string,
  hostName: string,
  extensionId: string,
): ResolvedNativeHost {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new Error('Invalid native messaging host manifest.');
  }

  const raw = manifest as Partial<NativeHostManifest>;
  if (raw.name !== hostName || raw.type !== 'stdio' || typeof raw.path !== 'string' || !raw.path.trim()) {
    throw new Error('Invalid native messaging host manifest.');
  }

  const expectedOrigin = `chrome-extension://${extensionId.toLowerCase()}/`;
  const allowedOrigins = Array.isArray(raw.allowed_origins) ? raw.allowed_origins : [];
  const isAllowed = allowedOrigins.some(
    origin => typeof origin === 'string' && origin.trim().toLowerCase() === expectedOrigin,
  );
  if (!isAllowed) {
    throw new Error('Access to the specified native messaging host is forbidden.');
  }

  const rawExePath = raw.path.trim();
  const executablePath = path.isAbsolute(rawExePath)
    ? rawExePath
    : path.resolve(path.dirname(manifestPath), rawExePath);
  if (!fs.existsSync(executablePath)) {
    throw new Error('Specified native messaging host not found.');
  }

  return {
    manifestPath,
    executablePath,
    manifest: {
      name: raw.name,
      description: typeof raw.description === 'string' ? raw.description : undefined,
      path: rawExePath,
      type: raw.type,
      allowed_origins: allowedOrigins.filter((o): o is string => typeof o === 'string'),
    },
  };
}

async function resolveNativeHost(hostName: string, extensionId: string): Promise<ResolvedNativeHost> {
  if (!isValidNativeHostName(hostName)) {
    throw new Error('Specified native messaging host not found.');
  }

  const manifestPath = await locateNativeHostManifestPath(hostName);
  if (!manifestPath) {
    throw new Error('Specified native messaging host not found.');
  }

  let parsed: unknown;
  try {
    const content = await fs.promises.readFile(manifestPath, 'utf8');
    parsed = JSON.parse(content.charCodeAt(0) === 0xfeff ? content.slice(1) : content);
  } catch {
    throw new Error('Specified native messaging host not found.');
  }

  return validateNativeHostManifest(parsed, manifestPath, hostName, extensionId);
}

function spawnNativeHostProcess(resolved: ResolvedNativeHost, extensionId: string): ChildProcessWithoutNullStreams {
  const originArg = `chrome-extension://${extensionId.toLowerCase()}/`;
  const spawnOptions = {
    cwd: path.dirname(resolved.executablePath),
    stdio: ['pipe', 'pipe', 'pipe'] as ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
    shell: false,
  };

  // On Windows, batch host wrappers (.bat/.cmd) require cmd.exe without shell interpolation
  if (process.platform === 'win32' && /\.(?:bat|cmd)$/i.test(resolved.executablePath)) {
    const comspec = process.env.ComSpec || 'cmd.exe';
    return spawn(comspec, ['/d', '/s', '/c', resolved.executablePath, originArg], spawnOptions);
  }

  return spawn(resolved.executablePath, [originArg], spawnOptions);
}

function killProcessGracefully(child: ChildProcessWithoutNullStreams | null): void {
  if (!child || child.killed) return;
  try {
    child.stdin.end();
  } catch {
    // Ignore already-closed stdin
  }
  const timer = setTimeout(() => {
    try {
      if (!child.killed && child.exitCode === null) {
        child.kill();
      }
    } catch {
      // Ignored
    }
  }, 500);
  timer.unref?.();
  child.once('exit', () => clearTimeout(timer));
}

/**
 * Implements Chrome/Edge Native Messaging stdio protocol (`sendNativeMessage` & `connectNative`)
 * for Electron browser extensions, enforcing manifest `allowed_origins` checks.
 */
export default class NativeMessagingHostManager {
  private readonly activePorts = new Map<string, ActiveNativePort>();

  public async sendNativeMessage(
    extensionId: string,
    hostName: string,
    message: unknown,
    timeoutMs = DEFAULT_SEND_TIMEOUT_MS,
  ): Promise<unknown> {
    const resolved = await resolveNativeHost(hostName, extensionId);
    const frame = encodeNativeMessage(message);

    return new Promise((resolve, reject) => {
      let settled = false;
      let child: ChildProcessWithoutNullStreams;

      try {
        child = spawnNativeHostProcess(resolved, extensionId);
      } catch {
        reject(new Error('Failed to start native messaging host.'));
        return;
      }

      const finish = (err: Error | null, reply?: unknown) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        killProcessGracefully(child);
        if (err) reject(err);
        else resolve(reply);
      };

      const timer = setTimeout(() => {
        finish(new Error('Native messaging host timed out.'));
      }, timeoutMs);

      const parser = new NativeMessageFrameParser(
        reply => finish(null, reply),
        err => finish(err),
      );

      child.stdout.on('data', (chunk: Buffer) => parser.push(chunk));
      child.stderr.on('data', () => {
        // Drain stderr so child process never blocks on a full pipe buffer
      });
      child.stdin.on('error', () => {
        // Handled via exit/error events
      });

      child.once('error', () => finish(new Error('Failed to start native messaging host.')));
      child.once('exit', () => finish(new Error('Native host has exited.')));

      try {
        child.stdin.write(frame);
      } catch {
        finish(new Error('Error when communicating with the native messaging host.'));
      }
    });
  }

  public connectNative(
    portId: string,
    extensionId: string,
    hostName: string,
    onMessage: (message: unknown) => void,
    onDisconnect: (errorMessage?: string) => void,
  ): void {
    const entry: ActiveNativePort = {
      portId,
      extensionId,
      hostName,
      child: null,
      pendingMessages: [],
      disconnected: false,
      onMessage,
      onDisconnect,
    };
    this.activePorts.set(portId, entry);

    const finalizeDisconnect = (errorMessage?: string) => {
      if (entry.disconnected) return;
      entry.disconnected = true;
      this.activePorts.delete(portId);
      killProcessGracefully(entry.child);
      entry.child = null;
      entry.pendingMessages.length = 0;
      try {
        entry.onDisconnect(errorMessage);
      } catch {
        // Ignored
      }
    };

    void resolveNativeHost(hostName, extensionId).then(
      resolved => {
        if (entry.disconnected) return;

        let child: ChildProcessWithoutNullStreams;
        try {
          child = spawnNativeHostProcess(resolved, extensionId);
        } catch {
          finalizeDisconnect('Failed to start native messaging host.');
          return;
        }

        entry.child = child;

        const parser = new NativeMessageFrameParser(
          msg => {
            if (!entry.disconnected) {
              entry.onMessage(msg);
            }
          },
          err => finalizeDisconnect(err.message),
        );

        child.stdout.on('data', (chunk: Buffer) => parser.push(chunk));
        child.stderr.on('data', () => {
          // Drain stderr to prevent pipe backpressure
        });
        child.stdin.on('error', () => {
          // Handled via exit/error events
        });

        child.once('error', () => finalizeDisconnect('Failed to start native messaging host.'));
        child.once('exit', () => finalizeDisconnect('Native host has exited.'));

        // Flush any messages posted while manifest lookup / spawn was in progress
        for (const pending of entry.pendingMessages.splice(0)) {
          this.writeToPort(entry, pending, finalizeDisconnect);
        }
      },
      err => {
        finalizeDisconnect(err instanceof Error ? err.message : String(err));
      },
    );
  }

  private writeToPort(entry: ActiveNativePort, message: unknown, onFail: (errorMessage?: string) => void): void {
    if (entry.disconnected || !entry.child) return;
    try {
      const frame = encodeNativeMessage(message);
      entry.child.stdin.write(frame);
    } catch (err) {
      onFail(err instanceof Error ? err.message : 'Error when communicating with the native messaging host.');
    }
  }

  public postMessage(portId: string, message: unknown): void {
    const entry = this.activePorts.get(portId);
    if (!entry || entry.disconnected) {
      throw new Error('Attempting to use a disconnected port object.');
    }

    if (!entry.child) {
      entry.pendingMessages.push(message);
      return;
    }

    this.writeToPort(entry, message, errMsg => {
      if (entry.disconnected) return;
      entry.disconnected = true;
      this.activePorts.delete(portId);
      killProcessGracefully(entry.child);
      entry.child = null;
      entry.onDisconnect(errMsg);
    });
  }

  public disconnectPort(portId: string): void {
    const entry = this.activePorts.get(portId);
    if (!entry || entry.disconnected) return;
    entry.disconnected = true;
    this.activePorts.delete(portId);
    killProcessGracefully(entry.child);
    entry.child = null;
    entry.pendingMessages.length = 0;
  }

  public disconnectAllForExtension(extensionId: string): void {
    for (const [portId, entry] of Array.from(this.activePorts.entries())) {
      if (entry.extensionId === extensionId) {
        this.disconnectPort(portId);
      }
    }
  }

  public dispose(): void {
    for (const portId of Array.from(this.activePorts.keys())) {
      this.disconnectPort(portId);
    }
  }
}
