import {LanguageDirection, LanguageManifest, TranslationDictionary} from '@lynx_common/types/localization';
import storageIpc from '@lynx_shared/ipc/storage';
import {useSyncExternalStore} from 'react';

import localizationIpc from '../ipc/localization';
import {BUILTIN_LANGUAGES, BUILTIN_TRANSLATIONS} from '../locales';

/**
 * Global reactive localization state.
 */
interface LocalizationState {
  locale: string;
  manifest: LanguageManifest;
  translations: TranslationDictionary;
  availableLanguages: LanguageManifest[];
  customFont: string;
}

const defaultManifest = BUILTIN_LANGUAGES[0]; // English
const fallbackDictionary = BUILTIN_TRANSLATIONS.en || {};

let currentState: LocalizationState = {
  locale: 'en',
  manifest: defaultManifest,
  translations: fallbackDictionary,
  availableLanguages: [...BUILTIN_LANGUAGES],
  customFont: '',
};

const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): LocalizationState {
  return currentState;
}

/**
 * Resolves a dot-notated key in a translation dictionary.
 */
function getNestedValue(dict: TranslationDictionary, keyPath: string): string | undefined {
  if (!dict) return undefined;
  const parts = keyPath.split('.');
  let current: any = dict;
  for (const part of parts) {
    if (current === undefined || current === null) return undefined;
    if (current[part] !== undefined) {
      current = current[part];
    } else if (typeof current === 'object') {
      const lowerPart = part.toLowerCase();
      const matchedKey = Object.keys(current).find(k => k.toLowerCase() === lowerPart);
      if (matchedKey) {
        current = current[matchedKey];
      } else {
        return undefined;
      }
    } else {
      return undefined;
    }
  }
  return typeof current === 'string' ? current : undefined;
}

/**
 * Interpolates variables formatted as {varName} into a template string.
 */
function interpolate(template: string, params?: Record<string, any>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, key) => {
    return params[key] !== undefined ? String(params[key]) : match;
  });
}

/**
 * Applies document language, layout direction, and font variables to DOM.
 */
export function applyLanguageToDOM(manifest: LanguageManifest, customFont?: string): void {
  if (typeof document === 'undefined') return;

  const root = document.documentElement;
  root.setAttribute('lang', manifest.id);
  root.setAttribute('dir', manifest.direction);

  if (customFont && customFont.trim().length > 0) {
    root.style.setProperty('--font-sans-stack', `${customFont.trim()}, Nunito, system-ui, sans-serif`);
  } else if (manifest.font?.sansStack) {
    root.style.setProperty('--font-sans-stack', manifest.font.sansStack);
  } else if (manifest.id === 'fa' || manifest.id === 'ar') {
    root.style.setProperty('--font-sans-stack', 'Vazirmatn, Nunito, system-ui, sans-serif');
  } else {
    root.style.removeProperty('--font-sans-stack');
  }
}

/**
 * Main translation lookup function.
 *
 * @param key - Dot-separated translation key (e.g. 'common.save', 'nav.home')
 * @param arg1 - Fallback string OR interpolation params object
 * @param arg2 - Fallback string OR interpolation params object
 */
export function t(key: string, arg1?: Record<string, any> | string, arg2?: Record<string, any> | string): string {
  let params: Record<string, any> | undefined;
  let fallback: string | undefined;

  if (typeof arg1 === 'string') {
    fallback = arg1;
    if (typeof arg2 === 'object' && arg2 !== null) {
      params = arg2;
    }
  } else if (typeof arg1 === 'object' && arg1 !== null) {
    params = arg1;
    if (typeof arg2 === 'string') {
      fallback = arg2;
    }
  } else if (typeof arg2 === 'string') {
    fallback = arg2;
  }

  // 1. Check active language dictionary
  const rawValue = getNestedValue(currentState.translations, key);
  if (rawValue !== undefined) {
    return interpolate(rawValue, params);
  }

  // 2. Check English fallback dictionary
  const rawFallbackValue = getNestedValue(fallbackDictionary, key);
  if (rawFallbackValue !== undefined) {
    return interpolate(rawFallbackValue, params);
  }

  // 3. Explicit fallback string or key itself
  return fallback !== undefined ? interpolate(fallback, params) : key;
}

/**
 * Sets the active application language and updates DOM attributes and persistent storage.
 */
export async function setLocale(localeId: string, customFont?: string, broadcast: boolean = true): Promise<void> {
  const targetId = localeId || 'en';
  let targetManifest = currentState.availableLanguages.find(l => l.id === targetId);

  if (!targetManifest) {
    targetManifest = BUILTIN_LANGUAGES.find(l => l.id === targetId) || defaultManifest;
  }

  // Load translations (from built-in cache or via IPC from file)
  let dict = BUILTIN_TRANSLATIONS[targetId];
  if (!dict) {
    try {
      dict = await localizationIpc.getTranslations(targetId);
    } catch (e) {
      console.warn(`Localization: Failed to fetch translations for ${targetId}:`, e);
      dict = fallbackDictionary;
    }
  }

  const effectiveFont = customFont !== undefined ? customFont : currentState.customFont;

  currentState = {
    ...currentState,
    locale: targetId,
    manifest: targetManifest,
    translations: dict,
    customFont: effectiveFont,
  };

  applyLanguageToDOM(targetManifest, effectiveFont);

  // Persist to storage and broadcast to other windows if initiating
  if (broadcast) {
    try {
      await localizationIpc.setActive(targetId, effectiveFont);
    } catch (e) {
      console.warn('Localization: Failed to broadcast active language via IPC:', e);
    }
    try {
      storageIpc.update('app', {
        language: targetId,
        customFont: effectiveFont,
      });
    } catch (e) {
      console.warn('Localization: Failed to persist language to storage:', e);
    }
  }

  notify();
}

let isSyncListenerRegistered = false;

/**
 * Initializes localization on renderer startup.
 */
export async function initLocalization(initialLocale?: string, initialCustomFont?: string): Promise<void> {
  const locale = initialLocale || 'en';
  const customFont = initialCustomFont || '';

  // Synchronously activate built-in translations first
  const builtin = BUILTIN_LANGUAGES.find(l => l.id === locale) || defaultManifest;
  currentState.locale = locale;
  currentState.manifest = builtin;
  currentState.translations = BUILTIN_TRANSLATIONS[locale] || fallbackDictionary;
  currentState.customFont = customFont;

  applyLanguageToDOM(builtin, customFont);

  // Register multi-window sync listener
  if (!isSyncListenerRegistered) {
    isSyncListenerRegistered = true;
    try {
      localizationIpc.onChanged(async data => {
        if (data && (data.locale !== currentState.locale || data.customFont !== currentState.customFont)) {
          await setLocale(data.locale, data.customFont, false);
        }
      });
    } catch (e) {
      console.warn('Localization: Failed to register onChanged listener:', e);
    }
  }

  // Asynchronously query available languages from main process (AppData & workspace)
  try {
    const remoteAvailable = await localizationIpc.getAvailable();
    if (Array.isArray(remoteAvailable) && remoteAvailable.length > 0) {
      // Merge with built-in, deduplicating by id
      const mergedMap = new Map<string, LanguageManifest>();
      for (const lang of BUILTIN_LANGUAGES) {
        mergedMap.set(lang.id, lang);
      }
      for (const lang of remoteAvailable) {
        mergedMap.set(lang.id, lang);
      }
      currentState.availableLanguages = Array.from(mergedMap.values());

      // If active language is a custom language, load its translations
      if (!BUILTIN_TRANSLATIONS[locale]) {
        const customDict = await localizationIpc.getTranslations(locale);
        if (customDict) {
          currentState.translations = customDict;
        }
      }

      notify();
    }
  } catch (err) {
    console.warn('Localization: Failed to query available languages from main process:', err);
  }
}

/**
 * React hook to access reactive translation functions and locale state.
 */
export function useTranslation() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  return {
    t,
    locale: state.locale,
    direction: state.manifest.direction as LanguageDirection,
    isRTL: state.manifest.direction === 'rtl',
    manifest: state.manifest,
    availableLanguages: state.availableLanguages,
    customFont: state.customFont,
    setLocale,
  };
}

/**
 * Singleton i18n object for imperative and extension usage.
 */
export const i18n = {
  t,
  setLocale,
  getLocale: () => currentState.locale,
  getDirection: () => currentState.manifest.direction,
  isRTL: () => currentState.manifest.direction === 'rtl',
  getManifest: () => currentState.manifest,
  getAvailableLanguages: () => currentState.availableLanguages,
};

if (typeof window !== 'undefined') {
  (window as any).__LYNX_I18N__ = i18n;
}
