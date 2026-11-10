export const BROWSER_FILE_EXTENSIONS = {
  documents: ['pdf', 'html', 'htm', 'xhtml', 'xht', 'xml', 'svg', 'mhtml', 'mht'],
  images: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'avif', 'apng'],
  audio: ['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac', 'opus', 'weba'],
  video: ['mp4', 'webm', 'ogv', 'mov', 'mkv'],
  text: [
    'txt',
    'md',
    'markdown',
    'json',
    'jsonc',
    'csv',
    'tsv',
    'log',
    'yaml',
    'yml',
    'js',
    'ts',
    'jsx',
    'tsx',
    'css',
    'scss',
    'less',
    'c',
    'cpp',
    'h',
    'hpp',
    'rs',
    'go',
    'java',
    'sql',
    'ini',
    'env',
    'toml',
    'diff',
    'patch',
  ],
} as const;

export const TERMINAL_FILE_EXTENSIONS = {
  scripts: ['bat', 'cmd', 'ps1', 'sh', 'bash', 'zsh', 'py', 'pyw'],
  executables: ['exe', 'com', 'msi', 'appimage', 'bin', 'lnk'],
} as const;

export type FileTarget = 'browser' | 'terminal';

export type FileCategory = keyof typeof BROWSER_FILE_EXTENSIONS | keyof typeof TERMINAL_FILE_EXTENSIONS | 'other';

const BROWSER_EXTENSIONS_SET = new Set<string>([
  ...BROWSER_FILE_EXTENSIONS.documents,
  ...BROWSER_FILE_EXTENSIONS.images,
  ...BROWSER_FILE_EXTENSIONS.audio,
  ...BROWSER_FILE_EXTENSIONS.video,
  ...BROWSER_FILE_EXTENSIONS.text,
]);

const TERMINAL_EXTENSIONS_SET = new Set<string>([
  ...TERMINAL_FILE_EXTENSIONS.scripts,
  ...TERMINAL_FILE_EXTENSIONS.executables,
]);

/**
 * Extracts the file extension (lowercase, without leading dot).
 */
export function getFileExtension(pathOrName: string): string {
  if (!pathOrName) return '';
  const clean = pathOrName.split('?')[0].split('#')[0];
  const lastDot = clean.lastIndexOf('.');
  if (lastDot === -1 || lastDot === clean.length - 1) return '';
  return clean.slice(lastDot + 1).toLowerCase();
}

/**
 * Checks whether the given file is a Windows shortcut (.lnk).
 */
export function isShortcutFile(pathOrName: string): boolean {
  return getFileExtension(pathOrName) === 'lnk';
}

/**
 * Resolves the execution/display target for a given file:
 * - 'terminal': executable binaries, Windows shortcuts, and runnable scripts
 * - 'browser': documents, media, images, and previewable text files
 * - null: unsupported file types
 */
export function getFileTarget(pathOrName: string): FileTarget | null {
  const ext = getFileExtension(pathOrName);
  if (!ext) return null;
  if (TERMINAL_EXTENSIONS_SET.has(ext)) return 'terminal';
  if (BROWSER_EXTENSIONS_SET.has(ext)) return 'browser';
  return null;
}

/**
 * Checks whether a given file path or name is supported by LynxHub (via Browser or Terminal).
 */
export function isFileSupported(pathOrName: string): boolean {
  return getFileTarget(pathOrName) !== null;
}

/**
 * Resolves the detailed category of a given file based on its extension.
 */
export function getFileCategory(pathOrName: string): FileCategory {
  const ext = getFileExtension(pathOrName);
  if (!ext) return 'other';

  if ((TERMINAL_FILE_EXTENSIONS.scripts as readonly string[]).includes(ext)) return 'scripts';
  if ((TERMINAL_FILE_EXTENSIONS.executables as readonly string[]).includes(ext)) return 'executables';
  if ((BROWSER_FILE_EXTENSIONS.documents as readonly string[]).includes(ext)) return 'documents';
  if ((BROWSER_FILE_EXTENSIONS.images as readonly string[]).includes(ext)) return 'images';
  if ((BROWSER_FILE_EXTENSIONS.audio as readonly string[]).includes(ext)) return 'audio';
  if ((BROWSER_FILE_EXTENSIONS.video as readonly string[]).includes(ext)) return 'video';
  if ((BROWSER_FILE_EXTENSIONS.text as readonly string[]).includes(ext)) return 'text';

  return 'other';
}

/**
 * Extracts a friendly file name from a path or URL.
 */
export function getFileName(pathOrName: string): string {
  if (!pathOrName) return '';
  const clean = pathOrName.split('?')[0].split('#')[0];
  const normalized = clean.replace(/\\/g, '/');
  const segments = normalized.split('/').filter(Boolean);
  return segments[segments.length - 1] || pathOrName;
}

/**
 * Extracts the parent directory path for a given file path.
 */
export function getFileDirectory(filePath: string): string {
  if (!filePath) return '';
  const normalized = filePath.replace(/\\/g, '/');
  const lastSlash = normalized.lastIndexOf('/');
  if (lastSlash === -1) return '';
  return filePath.slice(0, lastSlash);
}

/**
 * Builds the appropriate terminal execution command for a given file.
 * On Windows PowerShell, quoted paths use the call operator '&' so they execute instead of echoing.
 */
export function getTerminalCommand(filePath: string, args?: string): string {
  const ext = getFileExtension(filePath);
  const quoted = `"${filePath}"`;
  const extraArgs = args && args.trim().length > 0 ? ` ${args.trim()}` : '';

  const isWindows =
    typeof window !== 'undefined'
      ? window.osPlatform === 'win32'
      : typeof process !== 'undefined' && process.platform === 'win32';

  if (isWindows) {
    switch (ext) {
      case 'bat':
      case 'cmd':
      case 'exe':
      case 'com':
      case 'msi':
      case 'lnk':
        return `& ${quoted}${extraArgs}`;
      case 'ps1':
        return `powershell -ExecutionPolicy Bypass -File ${quoted}${extraArgs}`;
      case 'py':
      case 'pyw':
        return `python ${quoted}${extraArgs}`;
      case 'sh':
      case 'bash':
      case 'zsh':
        return `bash ${quoted}${extraArgs}`;
      default:
        return `& ${quoted}${extraArgs}`;
    }
  }

  // Non-Windows (Linux / macOS)
  switch (ext) {
    case 'sh':
    case 'bash':
    case 'zsh':
      return `bash ${quoted}${extraArgs}`;
    case 'py':
    case 'pyw':
      return `python3 ${quoted}${extraArgs}`;
    case 'appimage':
    case 'bin':
    default:
      return `${quoted}${extraArgs}`;
  }
}
