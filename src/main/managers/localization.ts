import {copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {basename, extname, join, resolve} from 'node:path';

import {LOCALIZATIONS_FOLDER_NAME} from '@lynx_common/consts';
import {localizationChannels} from '@lynx_common/consts/ipcChannels/localization';
import {LanguageManifest, LanguagePack, TranslationDictionary} from '@lynx_common/types/localization';
import {isDev} from '@lynx_common/utils';
import {sendToMain} from '@lynx_main/ipc/sender';
import classHolder from '@lynx_main/managers/classHolder';
import {getWebContentsIfAvailable} from '@lynx_main/utils';
import {decompress} from '@lynxhub/7zip';
import {app, dialog, shell} from 'electron';

import enManifest from '../../../localization/en/manifest.json';
import enTranslations from '../../../localization/en/translations.json';
import faManifest from '../../../localization/fa/manifest.json';
import faTranslations from '../../../localization/fa/translations.json';
import {getAppDirectory} from './dataFolder';

/**
 * Built-in core languages shipped with LynxHub.
 */
const BUILT_IN_LANGUAGES: LanguagePack[] = [
  {manifest: enManifest as LanguageManifest, translations: enTranslations as TranslationDictionary},
  {manifest: faManifest as LanguageManifest, translations: faTranslations as TranslationDictionary},
];

/**
 * Manages discovery, loading, and installation of modular language packages.
 * Scans built-in definitions, workspace root, and the AppData/Localizations folder.
 */
export default class LocalizationManager {
  private readonly appDataLocalizationsDir: string;
  private readonly workspaceLocalizationsDir: string;

  constructor() {
    this.appDataLocalizationsDir = getAppDirectory(LOCALIZATIONS_FOLDER_NAME);
    this.workspaceLocalizationsDir = resolve(app.getAppPath(), 'localization');
    this.ensureDirectories();
  }

  /**
   * Ensures the localizations storage directory exists in AppData.
   */
  private ensureDirectories(): void {
    try {
      if (!existsSync(this.appDataLocalizationsDir)) {
        mkdirSync(this.appDataLocalizationsDir, {recursive: true});
      }
    } catch (err) {
      console.warn('LocalizationManager: Failed to create localizations directory:', err);
    }
  }

  /**
   * Scans a target directory for valid language subfolders containing manifest.json.
   */
  private scanDirectory(dirPath: string): Map<string, {manifest: LanguageManifest; dir: string}> {
    const results = new Map<string, {manifest: LanguageManifest; dir: string}>();
    if (!existsSync(dirPath)) return results;

    try {
      const entries = readdirSync(dirPath, {withFileTypes: true});
      for (const entry of entries) {
        if (!entry.isDirectory() || entry.name === 'template' || entry.name.startsWith('.')) {
          continue;
        }

        const subDir = join(dirPath, entry.name);
        const manifestPath = join(subDir, 'manifest.json');
        const translationsPath = join(subDir, 'translations.json');

        if (existsSync(manifestPath) && existsSync(translationsPath)) {
          try {
            const manifestContent = readFileSync(manifestPath, 'utf8');
            const manifest = JSON.parse(manifestContent) as LanguageManifest;
            if (manifest.id && manifest.name) {
              results.set(manifest.id, {manifest, dir: subDir});
            }
          } catch (e) {
            console.warn(`LocalizationManager: Failed to parse language in ${subDir}:`, e);
          }
        }
      }
    } catch (err) {
      console.warn(`LocalizationManager: Error scanning ${dirPath}:`, err);
    }

    return results;
  }

  /**
   * Gets a list of all available languages (built-in, workspace, and installed).
   */
  public async getAvailableLanguages(): Promise<LanguageManifest[]> {
    const manifestMap = new Map<string, LanguageManifest>();

    // 1. Core built-in languages
    for (const pack of BUILT_IN_LANGUAGES) {
      manifestMap.set(pack.manifest.id, {...pack.manifest, isBuiltIn: true});
    }

    // 2. Workspace languages (development)
    if (isDev() && existsSync(this.workspaceLocalizationsDir)) {
      const workspaceLangs = this.scanDirectory(this.workspaceLocalizationsDir);
      for (const [id, item] of workspaceLangs.entries()) {
        manifestMap.set(id, item.manifest);
      }
    }

    // 3. User-installed languages in AppData (highest priority)
    const appDataLangs = this.scanDirectory(this.appDataLocalizationsDir);
    for (const [id, item] of appDataLangs.entries()) {
      manifestMap.set(id, item.manifest);
    }

    return Array.from(manifestMap.values());
  }

  /**
   * Loads the full translation dictionary for a requested language ID.
   * Falls back to built-in translations if no override exists.
   */
  public async getTranslations(id: string): Promise<TranslationDictionary> {
    // 1. Check AppData folder
    const appDataDir = join(this.appDataLocalizationsDir, id);
    const appDataTranslations = join(appDataDir, 'translations.json');
    if (existsSync(appDataTranslations)) {
      try {
        return JSON.parse(readFileSync(appDataTranslations, 'utf8'));
      } catch (err) {
        console.warn(`LocalizationManager: Failed to read AppData translations for ${id}:`, err);
      }
    }

    // 2. Check workspace folder (development)
    if (isDev()) {
      const workspaceDir = join(this.workspaceLocalizationsDir, id);
      const workspaceTranslations = join(workspaceDir, 'translations.json');
      if (existsSync(workspaceTranslations)) {
        try {
          return JSON.parse(readFileSync(workspaceTranslations, 'utf8'));
        } catch (err) {
          console.warn(`LocalizationManager: Failed to read workspace translations for ${id}:`, err);
        }
      }
    }

    // 3. Check built-in translations
    const builtIn = BUILT_IN_LANGUAGES.find(pack => pack.manifest.id === id);
    if (builtIn) {
      return builtIn.translations;
    }

    // Fallback to English
    return enTranslations as TranslationDictionary;
  }

  /**
   * Opens the localizations folder in the operating system's file manager.
   */
  public async openLocalizationsFolder(): Promise<void> {
    this.ensureDirectories();
    await shell.openPath(this.appDataLocalizationsDir);
  }

  /**
   * Broadcasts language and font changes to all open windows.
   */
  public broadcastLanguageChange(locale: string, customFont?: string): void {
    const {childWindowManager, quickWindowManager, toastWindow} = classHolder;

    sendToMain(localizationChannels.changed, {locale, customFont});

    const childWebContents = childWindowManager?.getWebContent();
    if (childWebContents && !childWebContents.isDestroyed()) {
      childWebContents.send(localizationChannels.changed, {locale, customFont});
    }

    const quickWeb = getWebContentsIfAvailable(quickWindowManager?.getWindow());
    if (quickWeb) quickWeb.send(localizationChannels.changed, {locale, customFont});

    const toast = getWebContentsIfAvailable(toastWindow);
    if (toast) toast.send(localizationChannels.changed, {locale, customFont});
  }

  /**
   * Prompts the user to select a translation folder or archive/json file and imports it.
   */
  public async importLanguageDialog(): Promise<boolean> {
    const result = await dialog.showOpenDialog({
      title: 'Import Language Pack',
      properties: ['openDirectory', 'openFile'],
      filters: [
        {name: 'Language Packages', extensions: ['7z', 'zip', 'json', 'tar', 'gz']},
        {name: 'All Files', extensions: ['*']},
      ],
    });

    if (result.canceled || result.filePaths.length === 0) {
      return false;
    }

    const selectedPath = result.filePaths[0];
    return this.importLanguageFromPath(selectedPath);
  }

  /**
   * Imports a language pack from a given archive, json file, or directory path.
   */
  public async importLanguageFromPath(sourcePath: string): Promise<boolean> {
    this.ensureDirectories();

    try {
      const lower = sourcePath.toLowerCase();

      // 1. If it's a compressed archive (7z, zip, tar.gz)
      if (lower.endsWith('.7z') || lower.endsWith('.zip') || lower.endsWith('.tar.gz') || lower.endsWith('.tgz')) {
        const tempExtractDir = join(tmpdir(), `lynxhub-lang-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
        mkdirSync(tempExtractDir, {recursive: true});

        try {
          await decompress(sourcePath, tempExtractDir);

          // Find manifest.json in root or immediate subdirectory
          let foundDir = tempExtractDir;
          if (!existsSync(join(foundDir, 'manifest.json'))) {
            const subs = readdirSync(tempExtractDir, {withFileTypes: true}).filter(d => d.isDirectory());
            for (const sub of subs) {
              if (existsSync(join(tempExtractDir, sub.name, 'manifest.json'))) {
                foundDir = join(tempExtractDir, sub.name);
                break;
              }
            }
          }

          const manifestPath = join(foundDir, 'manifest.json');
          if (existsSync(manifestPath)) {
            const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as LanguageManifest;
            const targetId = manifest.id || basename(sourcePath, extname(sourcePath));
            const targetDir = join(this.appDataLocalizationsDir, targetId);

            mkdirSync(targetDir, {recursive: true});
            cpSync(foundDir, targetDir, {recursive: true});
            return true;
          }
        } finally {
          try {
            rmSync(tempExtractDir, {recursive: true, force: true});
          } catch {
            // ignore cleanup failure
          }
        }
      }

      // 2. If it's a JSON file, check if it has manifest or translations
      if (sourcePath.endsWith('.json')) {
        const content = JSON.parse(readFileSync(sourcePath, 'utf8'));
        const id = content.manifest?.id || content.id || basename(sourcePath, '.json');
        const targetDir = join(this.appDataLocalizationsDir, id);

        mkdirSync(targetDir, {recursive: true});

        if (content.manifest && content.translations) {
          copyFileSync(sourcePath, join(targetDir, 'package.json'));
          // Write separate manifest and translations
          writeFileSync(join(targetDir, 'manifest.json'), JSON.stringify(content.manifest, null, 2), 'utf8');
          writeFileSync(join(targetDir, 'translations.json'), JSON.stringify(content.translations, null, 2), 'utf8');
        } else {
          writeFileSync(join(targetDir, 'translations.json'), JSON.stringify(content, null, 2), 'utf8');
        }

        return true;
      }

      // 3. If it's a directory
      const manifestPath = join(sourcePath, 'manifest.json');
      if (existsSync(manifestPath)) {
        const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as LanguageManifest;
        const targetDir = join(this.appDataLocalizationsDir, manifest.id || basename(sourcePath));
        cpSync(sourcePath, targetDir, {recursive: true});
        return true;
      }
    } catch (err) {
      console.error('LocalizationManager: Failed to import language pack:', err);
    }

    return false;
  }
}
