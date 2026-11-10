export type LanguageDirection = 'ltr' | 'rtl';

/**
 * Font configuration for a specific language.
 */
export type LanguageFontConfig = {
  /** Primary font family name (e.g. 'Vazirmatn', 'Nunito') */
  family?: string;
  /** Full CSS sans-serif font stack */
  sansStack?: string;
  /** Full CSS monospace font stack */
  monoStack?: string;
  /** Optional URL or relative path to a custom font file */
  customFontUrl?: string;
};

/**
 * Metadata describing a language package.
 */
export type LanguageManifest = {
  /** Unique language code (e.g. 'en', 'fa', 'zh-CN', 'es') */
  id: string;
  /** English display name (e.g. 'Persian', 'English') */
  name: string;
  /** Native display name (e.g. 'فارسی', 'English') */
  nativeName: string;
  /** Text layout direction */
  direction: LanguageDirection;
  /** Name of the translator or organization */
  author?: string;
  /** Language pack version */
  version?: string;
  /** Custom font options for this language */
  font?: LanguageFontConfig;
  /** Whether this is a core built-in language */
  isBuiltIn?: boolean;
};

/**
 * Recursive translation dictionary mapping keys to strings or nested dictionaries.
 */
export type TranslationDictionary = {
  [key: string]: string | TranslationDictionary;
};

/**
 * Complete language pack containing manifest metadata and translation mappings.
 */
export type LanguagePack = {
  manifest: LanguageManifest;
  translations: TranslationDictionary;
};
