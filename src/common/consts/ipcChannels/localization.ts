/**
 * IPC channels for localization management.
 * Handles fetching available languages, loading translations, switching language,
 * and opening or importing localizations.
 */
export const localizationChannels = {
  getAvailable: 'localization:get-available',
  getTranslations: 'localization:get-translations',
  getActive: 'localization:get-active',
  setActive: 'localization:set-active',
  openFolder: 'localization:open-folder',
  importLanguage: 'localization:import-language',
  changed: 'localization:changed',
} as const;
