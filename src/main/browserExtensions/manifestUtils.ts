import fs from 'node:fs';
import path from 'node:path';

export interface ExtensionCommandInfo {
  name: string;
  description: string;
  shortcut: string;
}

export interface ParsedExtensionManifest {
  raw: Record<string, any>;
  name: string;
  version: string;
  description: string;
  author?: string;
  homepageUrl?: string;
  manifestVersion: 2 | 3;
  defaultTitle: string;
  popupPath?: string;
  optionsPath?: string;
  optionsOpenInTab: boolean;
  permissions: string[];
  optionalPermissions: string[];
  hostPermissions: string[];
  contentScriptMatches: string[];
  commands: ExtensionCommandInfo[];
  hasBackgroundPage: boolean;
  hasServiceWorker: boolean;
  serviceWorkerPath?: string;
  iconPath?: string;
  updateUrl?: string;
  key?: string;
}

const MSG_TOKEN_REGEX = /__MSG_([A-Za-z0-9_@]+)__/g;
const MAX_ICON_BYTES = 5 * 1024 * 1024;

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
};

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function normalizeRelativeAssetPath(assetPath?: unknown): string | undefined {
  if (typeof assetPath !== 'string') return undefined;
  const trimmed = assetPath.trim().replace(/^\/+/, '');
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Resolves a relative path safely within extensionDir, returning null if it escapes the directory.
 */
export function resolveSafeExtensionPath(extensionDir: string, relativePath: string): string | null {
  const root = path.resolve(extensionDir);
  const cleaned = normalizeRelativeAssetPath(relativePath);
  if (!cleaned) return null;

  const candidate = path.resolve(root, cleaned);
  const rel = path.relative(root, candidate);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    return null;
  }
  return candidate;
}

function isHostPattern(entry: string): boolean {
  return entry === '<all_urls>' || entry.includes('://');
}

function buildLocaleCandidates(requestedLocale?: string, defaultLocale?: string): string[] {
  const candidates: string[] = [];
  const pushLocale = (loc?: string) => {
    if (!loc || typeof loc !== 'string') return;
    const normalized = loc.trim().replace(/-/g, '_');
    if (!normalized) return;
    candidates.push(normalized);
    const base = normalized.split('_')[0];
    if (base && base !== normalized) {
      candidates.push(base);
    }
  };

  pushLocale(requestedLocale);
  pushLocale(defaultLocale);
  pushLocale('en');
  pushLocale('en_US');

  return Array.from(new Set(candidates));
}

async function loadLocaleMessages(
  extensionDir: string,
  requestedLocale?: string,
  defaultLocale?: string,
): Promise<Map<string, string>[]> {
  const localesDir = path.join(extensionDir, '_locales');
  let entries: fs.Dirent[];
  try {
    entries = await fs.promises.readdir(localesDir, {withFileTypes: true});
  } catch {
    return [];
  }

  const dirByLower = new Map<string, string>();
  for (const entry of entries) {
    if (entry.isDirectory()) {
      dirByLower.set(entry.name.toLowerCase(), entry.name);
    }
  }

  const candidates = buildLocaleCandidates(requestedLocale, defaultLocale);
  const tables: Map<string, string>[] = [];

  for (const candidate of candidates) {
    const actualDir = dirByLower.get(candidate.toLowerCase());
    if (!actualDir) continue;

    const messagesPath = path.join(localesDir, actualDir, 'messages.json');
    try {
      const content = stripBom(await fs.promises.readFile(messagesPath, 'utf8'));
      const parsed = JSON.parse(content) as Record<string, {message?: string}>;
      if (!parsed || typeof parsed !== 'object') continue;

      const map = new Map<string, string>();
      for (const [key, val] of Object.entries(parsed)) {
        if (val && typeof val.message === 'string') {
          map.set(key.toLowerCase(), val.message);
        }
      }
      if (map.size > 0) {
        tables.push(map);
      }
    } catch {
      // Ignore malformed individual locale files and continue fallback chain
    }
  }

  return tables;
}

function resolveLocalizedText(value: unknown, localeTables: Map<string, string>[]): string {
  if (typeof value !== 'string') return '';
  if (!value.includes('__MSG_') || localeTables.length === 0) return value;

  return value.replace(MSG_TOKEN_REGEX, (fullMatch, key: string) => {
    const lowerKey = key.toLowerCase();
    for (const table of localeTables) {
      const found = table.get(lowerKey);
      if (found !== undefined) return found;
    }
    return fullMatch;
  });
}

function normalizeIconMap(iconField: unknown): Record<number, string> {
  const map: Record<number, string> = {};
  if (typeof iconField === 'string') {
    const normalized = normalizeRelativeAssetPath(iconField);
    if (normalized) map[48] = normalized;
    return map;
  }

  if (iconField && typeof iconField === 'object') {
    for (const [sizeKey, rawPath] of Object.entries(iconField as Record<string, unknown>)) {
      const size = Number.parseInt(sizeKey, 10);
      const normalized = normalizeRelativeAssetPath(rawPath);
      if (Number.isFinite(size) && size > 0 && normalized) {
        map[size] = normalized;
      }
    }
  }

  return map;
}

function pickSizeFromMap(iconMap: Record<number, string>, preferredSize: number): string | undefined {
  const sizes = Object.keys(iconMap)
    .map(Number)
    .filter(n => Number.isFinite(n) && n > 0)
    .sort((a, b) => a - b);

  if (sizes.length === 0) return undefined;

  const matchingOrLarger = sizes.find(s => s >= preferredSize);
  const chosenSize = matchingOrLarger ?? sizes[sizes.length - 1];
  return iconMap[chosenSize];
}

/**
 * Picks the best icon path from action.default_icon / browser_action.default_icon / page_action.default_icon / icons.
 * Selects the smallest size >= preferredSize (or the largest available size if none reach preferredSize).
 */
export function pickBestIconPath(manifest: Record<string, any>, preferredSize = 48): string | undefined {
  const actionObj = manifest.action ?? manifest.browser_action ?? manifest.page_action;
  const actionIcons = normalizeIconMap(actionObj?.default_icon);
  const manifestIcons = normalizeIconMap(manifest.icons);

  // Combine so high-res manifest.icons (e.g. 48/128) fill gaps when default_icon only provides 16/32
  const mergedIcons: Record<number, string> = {...manifestIcons, ...actionIcons};
  return pickSizeFromMap(mergedIcons, preferredSize);
}

function extractAuthor(rawAuthor: unknown): string | undefined {
  if (typeof rawAuthor === 'string') {
    const trimmed = rawAuthor.trim();
    return trimmed || undefined;
  }
  if (rawAuthor && typeof rawAuthor === 'object' && typeof (rawAuthor as {email?: unknown}).email === 'string') {
    const email = (rawAuthor as {email: string}).email.trim();
    return email || undefined;
  }
  return undefined;
}

function getPlatformShortcutKey(): 'mac' | 'windows' | 'linux' {
  if (process.platform === 'darwin') return 'mac';
  if (process.platform === 'win32') return 'windows';
  return 'linux';
}

function extractCommands(manifest: Record<string, any>, localeTables: Map<string, string>[]): ExtensionCommandInfo[] {
  const rawCommands = manifest.commands;
  if (!rawCommands || typeof rawCommands !== 'object') return [];

  const platformKey = getPlatformShortcutKey();
  const commands: ExtensionCommandInfo[] = [];

  for (const [name, details] of Object.entries(rawCommands as Record<string, any>)) {
    if (!details || typeof details !== 'object') continue;
    let shortcut = '';
    if (typeof details.suggested_key === 'string') {
      shortcut = details.suggested_key;
    } else if (details.suggested_key && typeof details.suggested_key === 'object') {
      shortcut = details.suggested_key[platformKey] || details.suggested_key.default || '';
    }

    const description =
      resolveLocalizedText(details.description, localeTables) ||
      (name === '_execute_action' || name === '_execute_browser_action' || name === '_execute_page_action'
        ? 'Activate the extension'
        : '');

    commands.push({name, description, shortcut});
  }

  return commands;
}

/**
 * Reads, validates, and localizes manifest.json from an unpacked extension directory.
 */
export async function readAndParseManifest(extensionDir: string, locale?: string): Promise<ParsedExtensionManifest> {
  const manifestPath = path.join(extensionDir, 'manifest.json');
  let rawText: string;
  try {
    rawText = stripBom(await fs.promises.readFile(manifestPath, 'utf8'));
  } catch (error) {
    throw new Error(`Could not read manifest.json in "${extensionDir}": ${(error as Error).message}`, {cause: error});
  }

  let raw: Record<string, any>;
  try {
    raw = JSON.parse(rawText);
  } catch (error) {
    throw new Error(`Invalid JSON in manifest.json: ${(error as Error).message}`, {cause: error});
  }

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid manifest.json: root must be a JSON object');
  }

  const manifestVersion = raw.manifest_version;
  if (manifestVersion !== 2 && manifestVersion !== 3) {
    throw new Error(
      `Unsupported manifest_version "${String(manifestVersion)}" (only Manifest V2 and V3 are supported)`,
    );
  }

  if (typeof raw.name !== 'string' || !raw.name.trim()) {
    throw new Error('Invalid manifest.json: missing required "name" field');
  }

  if (typeof raw.version !== 'string' || !raw.version.trim()) {
    throw new Error('Invalid manifest.json: missing required "version" field');
  }

  const localeTables = await loadLocaleMessages(extensionDir, locale, raw.default_locale);

  const name = resolveLocalizedText(raw.name, localeTables).trim();
  const description = resolveLocalizedText(raw.description ?? '', localeTables).trim();
  const actionObj = raw.action ?? raw.browser_action ?? raw.page_action;
  const defaultTitle = resolveLocalizedText(actionObj?.default_title, localeTables).trim() || name;

  const popupPath = normalizeRelativeAssetPath(
    raw.action?.default_popup ?? raw.browser_action?.default_popup ?? raw.page_action?.default_popup,
  );

  const optionsPath = normalizeRelativeAssetPath(raw.options_ui?.page ?? raw.options_page);
  const optionsOpenInTab = raw.options_ui ? raw.options_ui.open_in_tab !== false : true;

  // Separate API permissions vs host match patterns consistently across MV2 and MV3
  const rawPerms: string[] = Array.isArray(raw.permissions)
    ? raw.permissions.filter((p: unknown): p is string => typeof p === 'string')
    : [];
  const rawOptionalPerms: string[] = Array.isArray(raw.optional_permissions)
    ? raw.optional_permissions.filter((p: unknown): p is string => typeof p === 'string')
    : [];
  const rawHostPerms: string[] = Array.isArray(raw.host_permissions)
    ? raw.host_permissions.filter((p: unknown): p is string => typeof p === 'string')
    : [];

  const permissions: string[] = [];
  const hostSet = new Set<string>(rawHostPerms);

  for (const perm of rawPerms) {
    if (isHostPattern(perm)) {
      hostSet.add(perm);
    } else {
      permissions.push(perm);
    }
  }

  const optionalPermissions: string[] = [];
  for (const perm of rawOptionalPerms) {
    if (!isHostPattern(perm)) {
      optionalPermissions.push(perm);
    }
  }

  const contentScriptMatchSet = new Set<string>();
  if (Array.isArray(raw.content_scripts)) {
    for (const cs of raw.content_scripts) {
      if (cs && Array.isArray(cs.matches)) {
        for (const match of cs.matches) {
          if (typeof match === 'string') contentScriptMatchSet.add(match);
        }
      }
    }
  }

  const background = raw.background && typeof raw.background === 'object' ? raw.background : undefined;
  const serviceWorkerPath = normalizeRelativeAssetPath(background?.service_worker);
  const hasServiceWorker = Boolean(serviceWorkerPath);
  const hasBackgroundPage = Boolean(
    normalizeRelativeAssetPath(background?.page) ||
    (Array.isArray(background?.scripts) && background.scripts.length > 0),
  );

  return {
    raw,
    name,
    version: raw.version.trim(),
    description,
    author: extractAuthor(raw.author),
    homepageUrl: typeof raw.homepage_url === 'string' && raw.homepage_url.trim() ? raw.homepage_url.trim() : undefined,
    manifestVersion,
    defaultTitle,
    popupPath,
    optionsPath,
    optionsOpenInTab,
    permissions: Array.from(new Set(permissions)),
    optionalPermissions: Array.from(new Set(optionalPermissions)),
    hostPermissions: Array.from(hostSet),
    contentScriptMatches: Array.from(contentScriptMatchSet),
    commands: extractCommands(raw, localeTables),
    hasBackgroundPage,
    hasServiceWorker,
    serviceWorkerPath,
    iconPath: pickBestIconPath(raw, 48),
    updateUrl: typeof raw.update_url === 'string' && raw.update_url.trim() ? raw.update_url.trim() : undefined,
    key: typeof raw.key === 'string' && raw.key.trim() ? raw.key.trim() : undefined,
  };
}

/**
 * Loads the best extension icon from disk and returns a data:<mime>;base64,... URL.
 * Validates the icon path stays inside extensionDir to prevent path traversal.
 */
export async function resolveExtensionIconDataUrl(
  extensionDir: string,
  manifest: Record<string, any> | ParsedExtensionManifest,
  preferredSize = 48,
): Promise<string | undefined> {
  const rawManifest =
    manifest && typeof manifest === 'object' && 'raw' in manifest && manifest.raw
      ? (manifest as ParsedExtensionManifest).raw
      : (manifest as Record<string, any>);

  const candidatePaths: string[] = [];
  const primary = pickBestIconPath(rawManifest, preferredSize);
  if (primary) candidatePaths.push(primary);

  // Fall back to other icon sizes in case the preferred file is missing on disk
  const actionObj = rawManifest?.action ?? rawManifest?.browser_action ?? rawManifest?.page_action;
  const fallbackMaps = [normalizeIconMap(actionObj?.default_icon), normalizeIconMap(rawManifest?.icons)];
  for (const map of fallbackMaps) {
    for (const relPath of Object.values(map)) {
      if (!candidatePaths.includes(relPath)) candidatePaths.push(relPath);
    }
  }

  for (const relPath of candidatePaths) {
    const absPath = resolveSafeExtensionPath(extensionDir, relPath);
    if (!absPath) continue;

    try {
      const stat = await fs.promises.stat(absPath);
      if (!stat.isFile() || stat.size === 0 || stat.size > MAX_ICON_BYTES) continue;

      const bytes = await fs.promises.readFile(absPath);
      const ext = path.extname(absPath).toLowerCase();
      const mime = MIME_BY_EXT[ext] ?? 'image/png';
      return `data:${mime};base64,${bytes.toString('base64')}`;
    } catch {
      // Try next candidate size
    }
  }

  return undefined;
}
