import type {IBufferRange, IDisposable, ILink, ILinkProvider, ITerminalAddon, Terminal} from '@xterm/xterm';

export interface RichLinkifierOptions {
  enabled?: boolean;
  getCwd: () => string;
  onOpenUrl: (event: MouseEvent, url: string) => void;
  onOpenPath: (filePath: string) => void;
  checkPathsExist?: (paths: string[]) => Promise<boolean[]>;
}

export interface DetectedLink {
  startIndex: number;
  endIndex: number;
  text: string;
  kind: 'url' | 'path';
  target: string;
}

const WEB_URL_REGEX = /(?:https?|ftp|wss?):\/\/[^\s"'!*(){}|\\^<>`]*[^\s"':,.!?{}|\\^~[\]`()<>]/gi;
const FILE_URI_REGEX = /file:\/\/\/?[^\s"'`<>()[\]]+/gi;
const IPV4_PART = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
const IPV4_REGEX = new RegExp(
  `(?:^|(?<=[\\s"'\`(\\[<,=]))(${IPV4_PART}(?:\\.${IPV4_PART}){3}(?::\\d{1,5})?(?:\\/[^\\s"'\`<>\\)\\]]*)?)(?!\\.\\d)`,
  'g',
);

const PATH_REGEX = new RegExp(
  [
    // Windows drive path (e.g. C:\foo\bar.ts:10:2 or D:/foo/bar)
    '[a-zA-Z]:[\\\\/][^\\s"\'`<>|*?\x00-\x1f]+',
    // Windows UNC path (e.g. \\server\share\file)
    '\\\\\\\\[a-zA-Z0-9._-]+\\\\[^\\s"\'`<>|*?\x00-\x1f]+',
    // Home-relative path (e.g. ~/projects/app.ts)
    '~[\\\\/][^\\s"\'`<>|*?\x00-\x1f]+',
    // Unix absolute path (2+ segments or has file extension, avoiding /c or /w flags)
    '\\/(?:[^\\s"\'`<>|*?\x00-\x1f/]+\\/)+[^\\s"\'`<>|*?\x00-\x1f/]*',
    '\\/[^\\s"\'`<>|*?\x00-\x1f/]+\\.[a-zA-Z0-9]{1,10}(?::\\d+(?::\\d+)?)?',
    // Relative path with separator (e.g. ./foo, ../bar, src/index.ts:45:12)
    '(?:\\.\\.?[\\\\/]|[a-zA-Z0-9._-]+[\\\\/])[^\\s"\'`<>|*?\x00-\x1f]+',
    // Bare filename with :line(:col) (e.g. index.ts:45:12)
    '[a-zA-Z0-9._-]+\\.[a-zA-Z0-9]{1,8}:\\d+(?::\\d+)?',
  ].join('|'),
  'g',
);

const TRAILING_PUNCT_REGEX = /[.,;:'")\]}]+$/;
const LINE_COL_SUFFIX_REGEX = /(?::\d+(?::\d+)?|\(\d+,\s*\d+\))$/;

/**
 * Strips trailing line/column suffixes (e.g. `:45:12` or `(45, 12)`) from a file path.
 */
export function stripLineColumnSuffix(rawPath: string): string {
  return rawPath.replace(LINE_COL_SUFFIX_REGEX, '');
}

/**
 * Converts a `file://` URI to a local filesystem path.
 */
export function fileUriToPath(uri: string): string {
  let pathPart = uri.replace(/^file:\/\//i, '');
  try {
    pathPart = decodeURIComponent(pathPart);
  } catch {
    // Keep raw path if URI decoding fails
  }
  // Convert /C:/... to C:/...
  if (/^\/[a-zA-Z]:/.test(pathPart)) {
    pathPart = pathPart.slice(1);
  }
  return stripLineColumnSuffix(pathPart);
}

/**
 * Resolves a matched terminal path (absolute, home-relative, or CWD-relative) into an openable filesystem path.
 * Returns `null` if the path is relative and `cwd` is empty.
 */
export function resolvePathAgainstCwd(rawPath: string, cwd: string): string | null {
  const clean = stripLineColumnSuffix(rawPath.trim());
  if (!clean) return null;

  // Already absolute (Windows drive, UNC, or POSIX root) or home-relative (~/)
  if (/^[a-zA-Z]:[\\/]/.test(clean) || clean.startsWith('\\\\') || clean.startsWith('/') || /^~[\\/]/.test(clean)) {
    return clean;
  }

  const trimmedCwd = cwd.trim();
  if (!trimmedCwd) return null;

  const isWinCwd = /^[a-zA-Z]:/.test(trimmedCwd) || trimmedCwd.startsWith('\\\\') || trimmedCwd.includes('\\');
  const sep = isWinCwd ? '\\' : '/';

  // Extract root prefix so '..' never climbs past drive/UNC/POSIX root
  let root = '';
  let restCwd = trimmedCwd;
  const driveMatch = /^([a-zA-Z]:)(?:[\\/](.*))?$/.exec(trimmedCwd);
  const uncMatch = /^(\\\\[^\\/]+[\\/][^\\/]+)(?:[\\/](.*))?$/.exec(trimmedCwd);

  if (driveMatch) {
    root = `${driveMatch[1]}${sep}`;
    restCwd = driveMatch[2] ?? '';
  } else if (uncMatch) {
    root = `${uncMatch[1].replace(/\//g, '\\')}\\`;
    restCwd = uncMatch[2] ?? '';
  } else if (trimmedCwd.startsWith('/')) {
    root = '/';
    restCwd = trimmedCwd.slice(1);
  }

  const segments = restCwd.split(/[\\/]+/).filter(Boolean);
  for (const part of clean.split(/[\\/]+/)) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (segments.length > 0) segments.pop();
    } else {
      segments.push(part);
    }
  }

  return `${root}${segments.join(sep)}`;
}

function overlapsRange(start: number, end: number, ranges: Array<[number, number]>): boolean {
  return ranges.some(([rStart, rEnd]) => start < rEnd && end > rStart);
}

/**
 * Extracts `file://` URIs, IPv4 addresses, and file paths from a single line of terminal text,
 * skipping any spans that overlap standard web URLs (handled by WebLinksAddon).
 */
export function extractLinksFromLine(lineText: string, cwd: string): DetectedLink[] {
  const occupied: Array<[number, number]> = [];
  const results: DetectedLink[] = [];

  // Reserve web URL spans so paths/IPs inside URLs are not double-linked
  WEB_URL_REGEX.lastIndex = 0;
  let webMatch: RegExpExecArray | null;
  while ((webMatch = WEB_URL_REGEX.exec(lineText)) !== null) {
    occupied.push([webMatch.index, webMatch.index + webMatch[0].length]);
  }

  // 1. file:// URIs
  FILE_URI_REGEX.lastIndex = 0;
  let fileUriMatch: RegExpExecArray | null;
  while ((fileUriMatch = FILE_URI_REGEX.exec(lineText)) !== null) {
    const raw = fileUriMatch[0].replace(TRAILING_PUNCT_REGEX, '');
    const start = fileUriMatch.index;
    const end = start + raw.length;
    if (!raw || overlapsRange(start, end, occupied)) continue;
    const target = fileUriToPath(raw);
    if (!target) continue;
    occupied.push([start, end]);
    results.push({startIndex: start, endIndex: end, text: raw, kind: 'path', target});
  }

  // 2. Bare IPv4 addresses (with optional :port/path)
  IPV4_REGEX.lastIndex = 0;
  let ipMatch: RegExpExecArray | null;
  while ((ipMatch = IPV4_REGEX.exec(lineText)) !== null) {
    const raw = ipMatch[1].replace(TRAILING_PUNCT_REGEX, '');
    const start = ipMatch.index;
    const end = start + raw.length;
    if (!raw || overlapsRange(start, end, occupied)) continue;
    occupied.push([start, end]);
    results.push({startIndex: start, endIndex: end, text: raw, kind: 'url', target: `http://${raw}`});
  }

  // 3. Windows, Unix, home-relative, and CWD-relative file paths
  PATH_REGEX.lastIndex = 0;
  let pathMatch: RegExpExecArray | null;
  while ((pathMatch = PATH_REGEX.exec(lineText)) !== null) {
    const raw = pathMatch[0].replace(TRAILING_PUNCT_REGEX, '');
    const start = pathMatch.index;
    const end = start + raw.length;
    if (!raw || overlapsRange(start, end, occupied)) continue;

    // Avoid matching inside a word (e.g. foo/bar matched after 'a' in 'afoo/bar')
    if (start > 0 && /[a-zA-Z0-9_]/.test(lineText[start - 1])) continue;

    const resolved = resolvePathAgainstCwd(raw, cwd);
    if (!resolved) continue;
    occupied.push([start, end]);
    results.push({startIndex: start, endIndex: end, text: raw, kind: 'path', target: resolved});
  }

  return results;
}

function getWindowedLineStrings(lineIndex: number, terminal: Terminal): [string[], number] {
  const buffer = terminal.buffer.active;
  let startLine = lineIndex;
  let endLine = lineIndex;
  const lines: string[] = [];
  let line = buffer.getLine(lineIndex);

  if (line) {
    const currentText = line.translateToString(true);
    if (line.isWrapped && currentText[0] !== ' ') {
      let charCount = 0;
      while ((line = buffer.getLine(--startLine)) && charCount < 2048) {
        const text = line.translateToString(true);
        charCount += text.length;
        lines.push(text);
        if (!line.isWrapped || text.includes(' ')) break;
      }
      lines.reverse();
    }

    lines.push(currentText);
    let charCount = 0;
    while ((line = buffer.getLine(++endLine)) && line.isWrapped && charCount < 2048) {
      const text = line.translateToString(true);
      charCount += text.length;
      lines.push(text);
      if (text.includes(' ')) break;
    }
  }

  return [lines, startLine];
}

function mapStringIndexToCell(
  terminal: Terminal,
  lineIndex: number,
  colIndex: number,
  offset: number,
): [number, number] {
  const buffer = terminal.buffer.active;
  const cell = buffer.getNullCell();
  let col = colIndex;
  let remaining = offset;
  let currentLine = lineIndex;

  while (remaining > 0) {
    const line = buffer.getLine(currentLine);
    if (!line) return [-1, -1];

    for (let x = col; x < line.length; ++x) {
      line.getCell(x, cell);
      const chars = cell.getChars();
      if (cell.getWidth()) {
        remaining -= chars.length || 1;
        if (x === line.length - 1 && chars === '') {
          const nextLine = buffer.getLine(currentLine + 1);
          if (nextLine?.isWrapped) {
            nextLine.getCell(0, cell);
            if (cell.getWidth() === 2) remaining += 1;
          }
        }
      }
      if (remaining < 0) return [currentLine, x];
    }
    currentLine++;
    col = 0;
  }

  return [currentLine, col];
}

const PATH_CACHE_TTL_MS = 2000;
const PATH_CACHE_MAX_SIZE = 256;

/**
 * xterm.js addon that detects Windows/Unix file paths, CWD-relative paths (with :line:col),
 * `file://` URIs, and bare IPv4 addresses, resolving relative paths dynamically against the terminal CWD.
 */
export class RichLinkifierAddon implements ITerminalAddon, ILinkProvider {
  private terminal?: Terminal;
  private linkProviderDisposable?: IDisposable;
  private enabled: boolean;
  private readonly pathCache = new Map<string, {exists: boolean; expiresAt: number}>();

  constructor(private readonly options: RichLinkifierOptions) {
    this.enabled = options.enabled ?? true;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public activate(terminal: Terminal): void {
    this.terminal = terminal;
    this.linkProviderDisposable = terminal.registerLinkProvider(this);
  }

  public dispose(): void {
    this.linkProviderDisposable?.dispose();
    this.linkProviderDisposable = undefined;
    this.terminal = undefined;
    this.pathCache.clear();
  }

  private getCachedPathExists(target: string, now: number): boolean | undefined {
    const entry = this.pathCache.get(target);
    if (!entry) return undefined;
    if (now >= entry.expiresAt) {
      this.pathCache.delete(target);
      return undefined;
    }
    return entry.exists;
  }

  private setCachedPathExists(target: string, exists: boolean, now: number): void {
    if (this.pathCache.size >= PATH_CACHE_MAX_SIZE) {
      this.pathCache.clear();
    }
    this.pathCache.set(target, {exists, expiresAt: now + PATH_CACHE_TTL_MS});
  }

  private buildLinks(terminal: Terminal, startLineIndex: number, detected: DetectedLink[]): ILink[] {
    const links: ILink[] = [];
    for (const item of detected) {
      const [startY, startX] = mapStringIndexToCell(terminal, startLineIndex, 0, item.startIndex);
      const [endY, endX] = mapStringIndexToCell(terminal, startY, startX, item.text.length);
      if (startY === -1 || startX === -1 || endY === -1 || endX === -1) continue;

      const range: IBufferRange = {
        start: {x: startX + 1, y: startY + 1},
        end: {x: endX, y: endY + 1},
      };

      links.push({
        range,
        text: item.text,
        decorations: {pointerCursor: true, underline: true},
        activate: event => {
          if (item.kind === 'url') {
            this.options.onOpenUrl(event, item.target);
          } else {
            this.options.onOpenPath(item.target);
          }
        },
      });
    }
    return links;
  }

  public provideLinks(bufferLineNumber: number, callback: (links: ILink[] | undefined) => void): void {
    if (!this.enabled || !this.terminal) {
      callback(undefined);
      return;
    }

    const [lines, startLineIndex] = getWindowedLineStrings(bufferLineNumber - 1, this.terminal);
    const fullLine = lines.join('');
    if (!fullLine) {
      callback(undefined);
      return;
    }

    const cwd = this.options.getCwd();
    const detected = extractLinksFromLine(fullLine, cwd);
    if (detected.length === 0) {
      callback(undefined);
      return;
    }

    const checkPathsExist = this.options.checkPathsExist;
    const pathTargets = Array.from(new Set(detected.filter(d => d.kind === 'path').map(d => d.target)));

    if (!checkPathsExist || pathTargets.length === 0) {
      const links = this.buildLinks(this.terminal, startLineIndex, detected);
      callback(links.length > 0 ? links : undefined);
      return;
    }

    const now = Date.now();
    const existsMap = new Map<string, boolean>();
    const uncached: string[] = [];

    for (const target of pathTargets) {
      const cached = this.getCachedPathExists(target, now);
      if (cached !== undefined) {
        existsMap.set(target, cached);
      } else {
        uncached.push(target);
      }
    }

    const emitFiltered = (terminal: Terminal) => {
      const filtered = detected.filter(item => item.kind !== 'path' || existsMap.get(item.target) === true);
      const links = this.buildLinks(terminal, startLineIndex, filtered);
      callback(links.length > 0 ? links : undefined);
    };

    if (uncached.length === 0) {
      emitFiltered(this.terminal);
      return;
    }

    void checkPathsExist(uncached)
      .then(results => {
        if (!this.enabled || !this.terminal) {
          callback(undefined);
          return;
        }
        const resolvedAt = Date.now();
        uncached.forEach((target, idx) => {
          const exists = Boolean(results[idx]);
          existsMap.set(target, exists);
          this.setCachedPathExists(target, exists, resolvedAt);
        });
        emitFiltered(this.terminal);
      })
      .catch(() => {
        callback(undefined);
      });
  }
}

export default RichLinkifierAddon;
