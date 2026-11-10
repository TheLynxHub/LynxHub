import {LanguageManifest, TranslationDictionary} from '@lynx_common/types/localization';

import {enLanguageManifest, enLanguageTranslations} from './en';
import {faLanguageManifest, faLanguageTranslations} from './fa';

export const BUILTIN_LANGUAGES: LanguageManifest[] = [enLanguageManifest, faLanguageManifest];

export const BUILTIN_TRANSLATIONS: Record<string, TranslationDictionary> = {
  en: enLanguageTranslations,
  fa: faLanguageTranslations,
};
