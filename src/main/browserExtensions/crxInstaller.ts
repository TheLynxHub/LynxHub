import {createHash, randomUUID} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import {decompress} from '@lynxhub/7zip';

import {
  bytesToExtensionId,
  deriveExtensionIdFromPath,
  deriveExtensionIdFromPublicKey,
  parseCrxBuffer,
} from './crxParser';
import {type ParsedExtensionManifest, readAndParseManifest, resolveExtensionIconDataUrl} from './manifestUtils';

export type ExtensionStoreSource = 'chrome-web-store' | 'edge-addons';
export type ExtensionArchiveSource = ExtensionStoreSource | 'crx' | 'zip';

export interface ParsedStoreInput {
  id: string;
  source: ExtensionStoreSource;
  storeUrl: string;
}

export interface StoreExtensionPreview {
  id: string;
  source: ExtensionStoreSource;
  name?: string;
  version?: string;
  description?: string;
  developer?: string;
  logoUrl?: string;
  storeUrl: string;
}

export interface DownloadProgress {
  loaded: number;
  total?: number;
  percent?: number;
}

export interface InstallProgressUpdate {
  stage: 'downloading' | 'extracting' | 'loading' | 'done' | 'error';
  message: string;
  extensionId?: string;
  progress?: number;
}

export interface InstallFromArchiveOptions {
  extensionsRootDir: string;
  expectedId?: string;
  source: ExtensionArchiveSource;
  storeUrl?: string;
  locale?: string;
  onProgress?: (progress: InstallProgressUpdate) => void;
}

export interface InstalledExtensionResult {
  extensionId: string;
  version: string;
  installPath: string;
  parsedManifest: ParsedExtensionManifest;
  iconUrl?: string;
  source: ExtensionArchiveSource;
  storeUrl?: string;
}

export interface ValidatedUnpackedResult {
  extensionId: string;
  version: string;
  installPath: string;
  parsedManifest: ParsedExtensionManifest;
  iconUrl?: string;
}

export interface StoreUpdateCheckResult {
  updateAvailable: boolean;
  latestVersion?: string;
  downloadUrl?: string;
}

const EXTENSION_ID_REGEX = /^[a-p]{32}$/i;
const CWS_URL_REGEX =
  /(?:chromewebstore\.google\.com|chrome\.google\.com\/webstore)\/detail\/(?:[^/?#]+\/)?([a-p]{32})(?:[/?#]|$)/i;
const EDGE_URL_REGEX = /microsoftedge\.microsoft\.com\/addons\/detail\/(?:[^/?#]+\/)?([a-p]{32})(?:[/?#]|$)/i;
const FALLBACK_CHROME_VERSION = '156.0.8078.129';
const MAX_DOWNLOAD_BYTES = 250 * 1024 * 1024; // 250 MB safety bound
const DOWNLOAD_TIMEOUT_MS = 60_000;
const METADATA_TIMEOUT_MS = 12_000;

function getChromeVersion(): string {
  return process.versions.chrome || FALLBACK_CHROME_VERSION;
}

function buildStoreUrl(id: string, source: ExtensionStoreSource): string {
  return source === 'edge-addons'
    ? `https://microsoftedge.microsoft.com/addons/detail/${id}`
    : `https://chromewebstore.google.com/detail/${id}`;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number.parseInt(dec, 10)));
}

function extractMetaContent(html: string, propertyName: string): string | undefined {
  const escaped = propertyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const forward = new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']*)["']`, 'i');
  const reverse = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${escaped}["']`, 'i');
  const match = forward.exec(html) ?? reverse.exec(html);
  return match?.[1] ? decodeHtmlEntities(match[1].trim()) : undefined;
}

/**
 * Compares two Chromium extension version strings (supports 1 to 4+ dot-separated numeric parts,
 * e.g. "1.60.0.1" > "1.60.0.0"). Returns -1, 0, or 1.
 */
export function compareExtensionVersions(v1: string, v2: string): -1 | 0 | 1 {
  const parseParts = (ver: string): number[] =>
    ver
      .trim()
      .split('.')
      .map(seg => {
        const match = /^\d+/.exec(seg.trim());
        return match ? Number.parseInt(match[0], 10) : 0;
      });

  const p1 = parseParts(v1);
  const p2 = parseParts(v2);
  const len = Math.max(p1.length, p2.length);

  for (let i = 0; i < len; i++) {
    const a = p1[i] ?? 0;
    const b = p2[i] ?? 0;
    if (a > b) return 1;
    if (a < b) return -1;
  }

  return 0;
}

/**
 * Parses a Chrome Web Store URL, Microsoft Edge Add-ons URL, or raw 32-char [a-p] extension ID.
 */
export function parseStoreInput(input: string, preferredSource?: ExtensionStoreSource): ParsedStoreInput {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('Please enter a Chrome Web Store URL, Edge Add-ons URL, or 32-character extension ID');
  }

  const cwsMatch = CWS_URL_REGEX.exec(trimmed);
  if (cwsMatch) {
    const id = cwsMatch[1].toLowerCase();
    return {id, source: 'chrome-web-store', storeUrl: buildStoreUrl(id, 'chrome-web-store')};
  }

  const edgeMatch = EDGE_URL_REGEX.exec(trimmed);
  if (edgeMatch) {
    const id = edgeMatch[1].toLowerCase();
    return {id, source: 'edge-addons', storeUrl: buildStoreUrl(id, 'edge-addons')};
  }

  if (EXTENSION_ID_REGEX.test(trimmed)) {
    const id = trimmed.toLowerCase();
    const source = preferredSource ?? 'chrome-web-store';
    return {id, source, storeUrl: buildStoreUrl(id, source)};
  }

  throw new Error(
    'Unrecognized store input. Provide a Chrome Web Store URL, Edge Add-ons URL, or 32-character extension ID (a-p).',
  );
}

/**
 * Best-effort metadata preview for Chrome Web Store or Microsoft Edge Add-ons extensions.
 * Never throws — falls back to a minimal preview with id, source, and storeUrl.
 */
export async function fetchStorePreview(id: string, source: ExtensionStoreSource): Promise<StoreExtensionPreview> {
  const normalizedId = id.trim().toLowerCase();
  const storeUrl = buildStoreUrl(normalizedId, source);
  const minimal: StoreExtensionPreview = {id: normalizedId, source, storeUrl};

  if (!EXTENSION_ID_REGEX.test(normalizedId)) {
    return minimal;
  }

  try {
    if (source === 'edge-addons') {
      const res = await fetch(`https://microsoftedge.microsoft.com/addons/getproductdetailsbycrxid/${normalizedId}`, {
        signal: AbortSignal.timeout(METADATA_TIMEOUT_MS),
      });
      if (!res.ok) return minimal;

      const data = (await res.json()) as Record<string, any>;
      let logoUrl = typeof data.logoUrl === 'string' && data.logoUrl.trim() ? data.logoUrl.trim() : undefined;
      if (logoUrl?.startsWith('//')) {
        logoUrl = `https:${logoUrl}`;
      }

      return {
        id: normalizedId,
        source,
        storeUrl,
        name: typeof data.name === 'string' ? data.name.trim() : undefined,
        version: typeof data.version === 'string' ? data.version.trim() : undefined,
        description:
          typeof data.shortDescription === 'string' && data.shortDescription.trim()
            ? data.shortDescription.trim()
            : typeof data.description === 'string'
              ? data.description.trim()
              : undefined,
        developer: typeof data.developer === 'string' ? data.developer.trim() : undefined,
        logoUrl,
      };
    }

    // Chrome Web Store: best-effort OpenGraph metadata from detail page
    const userAgent = [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      `(KHTML, like Gecko) Chrome/${getChromeVersion()} Safari/537.36`,
    ].join(' ');
    const res = await fetch(storeUrl, {
      signal: AbortSignal.timeout(METADATA_TIMEOUT_MS),
      headers: {
        'Accept-Language': 'en-US,en;q=0.9',
        'User-Agent': userAgent,
      },
    });
    if (!res.ok) return minimal;

    const html = await res.text();
    const rawTitle = extractMetaContent(html, 'og:title');
    const name = rawTitle?.replace(/\s*-\s*Chrome Web Store$/i, '').trim() || undefined;
    const description = extractMetaContent(html, 'og:description');
    const logoUrl = extractMetaContent(html, 'og:image');

    return {
      id: normalizedId,
      source,
      storeUrl,
      name,
      description,
      logoUrl,
    };
  } catch {
    return minimal;
  }
}

function buildStoreCrxUrl(id: string, source: ExtensionStoreSource): string {
  const chromeVer = encodeURIComponent(getChromeVersion());
  const xParam = `id%3D${id}%26installsource%3Dondemand%26uc`;
  if (source === 'edge-addons') {
    const base = 'https://edge.microsoft.com/extensionwebstorebase/v1/crx';
    return `${base}?response=redirect&prod=edgecrx&prodversion=${chromeVer}&acceptformat=crx3&x=${xParam}`;
  }
  const base = 'https://clients2.google.com/service/update2/crx';
  return `${base}?response=redirect&prodversion=${chromeVer}&acceptformat=crx2,crx3&x=${xParam}`;
}

/**
 * Downloads a signed CRX package from Chrome Web Store or Microsoft Edge Add-ons Store.
 */
export async function downloadStoreCrx(
  id: string,
  source: ExtensionStoreSource,
  onProgress?: (progress: DownloadProgress) => void,
): Promise<Buffer> {
  const normalizedId = id.trim().toLowerCase();
  if (!EXTENSION_ID_REGEX.test(normalizedId)) {
    throw new Error(`Invalid extension ID "${id}"`);
  }

  const downloadUrl = buildStoreCrxUrl(normalizedId, source);
  let res: Response;
  try {
    res = await fetch(downloadUrl, {
      redirect: 'follow',
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    });
  } catch (error) {
    throw new Error(`Network error downloading extension ${normalizedId} from ${source}: ${(error as Error).message}`, {
      cause: error,
    });
  }

  if (res.status === 204) {
    throw new Error(`Extension "${normalizedId}" is unavailable or incompatible on ${source} (HTTP 204)`);
  }
  if (res.status === 404) {
    throw new Error(`Extension "${normalizedId}" was not found on ${source} (HTTP 404)`);
  }
  if (!res.ok) {
    throw new Error(`Failed to download extension "${normalizedId}" from ${source} (HTTP ${res.status})`);
  }

  const contentLengthHeader = res.headers.get('content-length');
  const total = contentLengthHeader ? Number.parseInt(contentLengthHeader, 10) : undefined;
  if (total && total > MAX_DOWNLOAD_BYTES) {
    throw new Error(`Extension archive exceeds maximum allowed size (${MAX_DOWNLOAD_BYTES} bytes)`);
  }

  if (!res.body) {
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length === 0) {
      throw new Error(`Downloaded empty package for extension "${normalizedId}"`);
    }
    onProgress?.({loaded: buffer.length, total: buffer.length, percent: 100});
    return buffer;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;

  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    if (value) {
      loaded += value.byteLength;
      if (loaded > MAX_DOWNLOAD_BYTES) {
        await reader.cancel().catch(() => {});
        throw new Error(`Extension archive exceeds maximum allowed size (${MAX_DOWNLOAD_BYTES} bytes)`);
      }
      chunks.push(value);
      const percent = total && total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : undefined;
      onProgress?.({loaded, total, percent});
    }
  }

  const buffer = Buffer.concat(chunks.map(chunk => Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength)));
  if (buffer.length < 4) {
    throw new Error(`Downloaded empty or truncated package for extension "${normalizedId}"`);
  }

  // Validate that the response is actually a CRX or ZIP archive and not an HTML error page
  const magic = buffer.subarray(0, 4).toString('ascii');
  const sig = buffer.readUInt32LE(0);
  if (magic !== 'Cr24' && sig !== 0x04034b50) {
    throw new Error(`Store returned unexpected non-CRX response for "${normalizedId}"`);
  }

  return buffer;
}

async function locateManifestRoot(extractDir: string): Promise<string> {
  const directManifest = path.join(extractDir, 'manifest.json');
  try {
    if ((await fs.promises.stat(directManifest)).isFile()) {
      return extractDir;
    }
  } catch {
    // Not in root — check for a single top-level wrapper folder
  }

  const entries = (await fs.promises.readdir(extractDir, {withFileTypes: true})).filter(
    entry => entry.name !== '__MACOSX' && !entry.name.startsWith('.'),
  );
  const dirs = entries.filter(entry => entry.isDirectory());

  if (dirs.length === 1) {
    const nestedDir = path.join(extractDir, dirs[0].name);
    const nestedManifest = path.join(nestedDir, 'manifest.json');
    try {
      if ((await fs.promises.stat(nestedManifest)).isFile()) {
        return nestedDir;
      }
    } catch {
      // Fall through to error
    }
  }

  throw new Error('Archive does not contain a valid manifest.json at its root (or single wrapper folder)');
}

function sanitizePathSegment(segment: string): string {
  const cleaned = segment.replace(/[^0-9A-Za-z._-]/g, '_').replace(/^\.+/, '');
  return cleaned || '0';
}

async function moveDirectoryAtomically(srcDir: string, destDir: string): Promise<void> {
  await fs.promises.mkdir(path.dirname(destDir), {recursive: true});
  await fs.promises.rm(destDir, {recursive: true, force: true});

  try {
    await fs.promises.rename(srcDir, destDir);
  } catch (error) {
    // Cross-device fallback (EXDEV) or transient Windows AV lock fallback
    const code = (error as NodeJS.ErrnoException)?.code;
    if (code === 'EXDEV' || code === 'EPERM' || code === 'EACCES') {
      await fs.promises.cp(srcDir, destDir, {recursive: true});
      await fs.promises.rm(srcDir, {recursive: true, force: true});
    } else {
      throw error;
    }
  }
}

/**
 * Extracts a CRX2, CRX3, or ZIP buffer into <extensionsRootDir>/<extensionId>/<version>/,
 * strips _metadata/, injects manifest.key when signed, and returns parsed metadata + icon data URL.
 */
export async function installFromArchiveBuffer(
  buffer: Buffer,
  options: InstallFromArchiveOptions,
): Promise<InstalledExtensionResult> {
  const {extensionsRootDir, expectedId, source, storeUrl, locale, onProgress} = options;
  const parsedCrx = parseCrxBuffer(buffer);

  if (expectedId && parsedCrx.extensionId && expectedId.toLowerCase() !== parsedCrx.extensionId.toLowerCase()) {
    throw new Error(
      `CRX package ID mismatch: expected "${expectedId.toLowerCase()}", got "${parsedCrx.extensionId.toLowerCase()}"`,
    );
  }

  await fs.promises.mkdir(extensionsRootDir, {recursive: true});
  const tmpDir = path.join(extensionsRootDir, `_tmp_${randomUUID()}`);
  const zipFilePath = path.join(tmpDir, 'package.zip');
  const extractDir = path.join(tmpDir, 'unpacked');

  onProgress?.({
    stage: 'extracting',
    message: 'Extracting extension archive...',
    extensionId: parsedCrx.extensionId ?? expectedId,
  });

  try {
    await fs.promises.mkdir(extractDir, {recursive: true});
    await fs.promises.writeFile(zipFilePath, parsedCrx.zipBuffer);
    await decompress(zipFilePath, extractDir);

    const manifestRoot = await locateManifestRoot(extractDir);

    // Strip _metadata/ so Chromium does not emit reserved-directory warnings on loadExtension()
    await fs.promises.rm(path.join(manifestRoot, '_metadata'), {recursive: true, force: true});

    const manifestPath = path.join(manifestRoot, 'manifest.json');
    const rawText = (await fs.promises.readFile(manifestPath, 'utf8')).replace(/^\uFEFF/, '');
    let rawManifest: Record<string, any>;
    try {
      rawManifest = JSON.parse(rawText);
    } catch (error) {
      throw new Error(`Invalid manifest.json inside archive: ${(error as Error).message}`, {cause: error});
    }

    // Inject manifest.key from CRX public key so Electron assigns the exact canonical 32-char store ID
    if (parsedCrx.publicKey) {
      rawManifest.key = parsedCrx.publicKey.toString('base64');
      await fs.promises.writeFile(manifestPath, JSON.stringify(rawManifest, null, 2), 'utf8');
    }

    const parsedManifest = await readAndParseManifest(manifestRoot, locale);

    let canonicalId = parsedCrx.extensionId ?? expectedId?.toLowerCase() ?? null;
    if (!canonicalId && parsedManifest.key) {
      try {
        canonicalId = deriveExtensionIdFromPublicKey(parsedManifest.key);
      } catch {
        canonicalId = null;
      }
    }

    const hasManifestKey = Boolean(parsedCrx.publicKey || parsedManifest.key);
    const folderId =
      canonicalId ??
      bytesToExtensionId(
        createHash('sha256').update(`zip:${parsedManifest.name}:${parsedManifest.version}:${randomUUID()}`).digest(),
      );

    const safeVersion = sanitizePathSegment(parsedManifest.version);
    const installPath = path.join(extensionsRootDir, folderId, safeVersion);

    await moveDirectoryAtomically(manifestRoot, installPath);

    // For unsigned ZIPs without manifest.key, Chromium derives the ID from the unpacked install path
    const extensionId = hasManifestKey && canonicalId ? canonicalId : deriveExtensionIdFromPath(installPath);
    const iconUrl = await resolveExtensionIconDataUrl(installPath, parsedManifest);

    onProgress?.({
      stage: 'done',
      message: `Extracted ${parsedManifest.name} v${parsedManifest.version}`,
      extensionId,
      progress: 100,
    });

    return {
      extensionId,
      version: parsedManifest.version,
      installPath,
      parsedManifest,
      iconUrl,
      source,
      storeUrl,
    };
  } finally {
    await fs.promises.rm(tmpDir, {recursive: true, force: true}).catch(() => {});
  }
}

/**
 * Installs a local .crx or .zip extension file into extensionsRootDir.
 */
export async function installFromFilePath(
  filePath: string,
  extensionsRootDir: string,
  options?: {locale?: string; onProgress?: (progress: InstallProgressUpdate) => void},
): Promise<InstalledExtensionResult> {
  const resolved = path.resolve(filePath);
  const stat = await fs.promises.stat(resolved);
  if (!stat.isFile()) {
    throw new Error(`Extension archive path is not a file: "${resolved}"`);
  }
  if (stat.size > MAX_DOWNLOAD_BYTES) {
    throw new Error(`Extension file exceeds maximum allowed size (${MAX_DOWNLOAD_BYTES} bytes)`);
  }

  const ext = path.extname(resolved).toLowerCase();
  const source: ExtensionArchiveSource = ext === '.zip' ? 'zip' : 'crx';
  const buffer = await fs.promises.readFile(resolved);

  return installFromArchiveBuffer(buffer, {
    extensionsRootDir,
    source,
    locale: options?.locale,
    onProgress: options?.onProgress,
  });
}

/**
 * Validates an unpacked extension directory without modifying any files inside it.
 */
export async function validateUnpackedDirectory(dirPath: string, locale?: string): Promise<ValidatedUnpackedResult> {
  const resolved = path.resolve(dirPath);
  let stat: fs.Stats;
  try {
    stat = await fs.promises.stat(resolved);
  } catch (error) {
    throw new Error(`Extension directory not found: "${resolved}" (${(error as Error).message})`, {cause: error});
  }

  if (!stat.isDirectory()) {
    throw new Error(`Expected a directory for unpacked extension, got: "${resolved}"`);
  }

  const parsedManifest = await readAndParseManifest(resolved, locale);
  let extensionId: string;
  if (parsedManifest.key) {
    try {
      extensionId = deriveExtensionIdFromPublicKey(parsedManifest.key);
    } catch {
      extensionId = deriveExtensionIdFromPath(resolved);
    }
  } else {
    extensionId = deriveExtensionIdFromPath(resolved);
  }

  const iconUrl = await resolveExtensionIconDataUrl(resolved, parsedManifest);
  return {
    extensionId,
    version: parsedManifest.version,
    installPath: resolved,
    parsedManifest,
    iconUrl,
  };
}

function parseXmlUpdateCheck(xml: string): {status?: string; version?: string; codebase?: string} | null {
  const tagMatch = /<updatecheck\b([^>]*?)\/?>/i.exec(xml);
  if (!tagMatch) return null;

  const attrs = tagMatch[1];
  const getAttr = (name: string): string | undefined => {
    const match = new RegExp(`\\b${name}=["']([^"']+)["']`, 'i').exec(attrs);
    return match ? decodeHtmlEntities(match[1]) : undefined;
  };

  return {
    status: getAttr('status'),
    version: getAttr('version'),
    codebase: getAttr('codebase'),
  };
}

async function checkChromeStoreUpdate(id: string, currentVersion: string): Promise<StoreUpdateCheckResult> {
  const chromeVer = getChromeVersion();

  // Primary: Omaha 3.1 JSON endpoint
  try {
    const platform = process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : process.platform;
    const arch = process.arch === 'ia32' ? 'x86' : process.arch;

    const res = await fetch('https://update.googleapis.com/service/update2/json', {
      method: 'POST',
      signal: AbortSignal.timeout(METADATA_TIMEOUT_MS),
      headers: {
        'content-type': 'application/json',
        'X-Goog-Update-Interactivity': 'fg',
        'X-Goog-Update-AppId': id,
        'X-Goog-Update-Updater': `chromiumcrx-${chromeVer}`,
      },
      body: JSON.stringify({
        request: {
          '@updater': 'lynxhub',
          acceptformat: 'crx3',
          app: [{appid: id, updatecheck: {}}],
          os: {platform, arch},
          prodversion: chromeVer,
          protocol: '3.1',
          requestid: randomUUID(),
          sessionid: randomUUID(),
        },
      }),
    });

    if (res.ok) {
      const text = await res.text();
      const prefix = ")]}'\n";
      const jsonText = text.startsWith(prefix) ? text.slice(prefix.length) : text;
      const data = JSON.parse(jsonText);
      const appEntry = data?.response?.app?.[0];
      const updateCheck = appEntry?.updatecheck;

      if (updateCheck?.status === 'ok' && updateCheck?.manifest?.version) {
        const latestVersion = String(updateCheck.manifest.version);
        const codebase = updateCheck.urls?.url?.[0]?.codebase;
        const pkgName = updateCheck.manifest?.packages?.package?.[0]?.name;
        const downloadUrl =
          typeof codebase === 'string' && typeof pkgName === 'string'
            ? `${codebase}${pkgName}`
            : buildStoreCrxUrl(id, 'chrome-web-store');

        return {
          updateAvailable: compareExtensionVersions(latestVersion, currentVersion) > 0,
          latestVersion,
          downloadUrl,
        };
      }
    }
  } catch {
    // Fall back to XML update check endpoint
  }

  // Fallback: classic Omaha XML update check
  const cwsBase = 'https://clients2.google.com/service/update2/crx';
  const xmlUrl = `${cwsBase}?prodversion=${encodeURIComponent(chromeVer)}&acceptformat=crx2,crx3&x=id%3D${id}%26uc`;
  const res = await fetch(xmlUrl, {signal: AbortSignal.timeout(METADATA_TIMEOUT_MS)});
  if (!res.ok) {
    return {updateAvailable: false};
  }

  const parsed = parseXmlUpdateCheck(await res.text());
  if (!parsed?.version) {
    return {updateAvailable: false};
  }

  return {
    updateAvailable: compareExtensionVersions(parsed.version, currentVersion) > 0,
    latestVersion: parsed.version,
    downloadUrl: parsed.codebase || buildStoreCrxUrl(id, 'chrome-web-store'),
  };
}

async function checkEdgeStoreUpdate(id: string, currentVersion: string): Promise<StoreUpdateCheckResult> {
  const chromeVer = getChromeVersion();
  const verParam = encodeURIComponent(currentVersion || '0.0.0.0');
  // Edge update XML requires prod=edgecrx and v=<version>; omitting v= returns HTTP 500
  const edgeBase = 'https://edge.microsoft.com/extensionwebstorebase/v1/crx';
  const edgeParams = `prod=edgecrx&prodversion=${encodeURIComponent(chromeVer)}&acceptformat=crx3`;
  const xmlUrl = `${edgeBase}?${edgeParams}&x=id%3D${id}%26v%3D${verParam}%26uc`;

  try {
    const res = await fetch(xmlUrl, {signal: AbortSignal.timeout(METADATA_TIMEOUT_MS)});
    if (res.ok) {
      const parsed = parseXmlUpdateCheck(await res.text());
      if (parsed) {
        if (parsed.status === 'noupdate') {
          return {updateAvailable: false, latestVersion: currentVersion};
        }
        if (parsed.version) {
          return {
            updateAvailable: compareExtensionVersions(parsed.version, currentVersion) > 0,
            latestVersion: parsed.version,
            downloadUrl: parsed.codebase || buildStoreCrxUrl(id, 'edge-addons'),
          };
        }
      }
    }
  } catch {
    // Fall back to Edge metadata JSON
  }

  const preview = await fetchStorePreview(id, 'edge-addons');
  if (preview.version) {
    return {
      updateAvailable: compareExtensionVersions(preview.version, currentVersion) > 0,
      latestVersion: preview.version,
      downloadUrl: buildStoreCrxUrl(id, 'edge-addons'),
    };
  }

  return {updateAvailable: false};
}

/**
 * Checks whether a newer version of a Chrome Web Store or Microsoft Edge Add-ons extension is available.
 */
export async function checkStoreUpdate(
  id: string,
  currentVersion: string,
  source: ExtensionStoreSource,
): Promise<StoreUpdateCheckResult> {
  const normalizedId = id.trim().toLowerCase();
  if (!EXTENSION_ID_REGEX.test(normalizedId)) {
    return {updateAvailable: false};
  }

  return source === 'edge-addons'
    ? checkEdgeStoreUpdate(normalizedId, currentVersion)
    : checkChromeStoreUpdate(normalizedId, currentVersion);
}
