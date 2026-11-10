import {localizationChannels} from '@lynx_common/consts/ipcChannels/localization';
import type {LanguageManifest, TranslationDictionary} from '@lynx_common/types/localization';

import lynxIpc from './lynxIpc';

/**
 * Renderer-side IPC methods for localization management.
 */
const localizationIpc = {
  /** Fetches all available language packages */
  getAvailable: () => lynxIpc.invoke<LanguageManifest[]>(localizationChannels.getAvailable),

  /** Loads full translation dictionary for a given language ID */
  getTranslations: (id: string) => lynxIpc.invoke<TranslationDictionary>(localizationChannels.getTranslations, id),

  /** Gets the active language ID */
  getActive: () => lynxIpc.invoke<string>(localizationChannels.getActive),

  /** Sets the active language ID and optional custom font */
  setActive: (id: string, customFont?: string) =>
    lynxIpc.invoke<boolean>(localizationChannels.setActive, id, customFont),

  /** Opens the localizations folder in OS file explorer */
  openFolder: () => lynxIpc.invoke<void>(localizationChannels.openFolder),

  /** Opens file dialog to import a language pack */
  importLanguage: () => lynxIpc.invoke<boolean>(localizationChannels.importLanguage),

  /** Listens for global language or font changes across all windows */
  onChanged: (callback: (data: {locale: string; customFont?: string}) => void) =>
    lynxIpc.on(localizationChannels.changed, callback),
};

export default localizationIpc;
