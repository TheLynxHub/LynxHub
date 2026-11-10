import {localizationChannels} from '@lynx_common/consts/ipcChannels/localization';
import {MainHT} from '@lynx_common/types/ipc';
import {LanguageManifest, TranslationDictionary} from '@lynx_common/types/localization';
import classHolder from '@lynx_main/managers/classHolder';

import lynxIpc from './ipcWrapper';

/**
 * Initializes IPC listeners for the localization system.
 */
export default async function listenLocalization() {
  const localizationManager = await classHolder.waitForClass('localizationManager');

  localizationIpc.handle.getAvailable(() => localizationManager.getAvailableLanguages());
  localizationIpc.handle.getTranslations((id: string) => localizationManager.getTranslations(id));
  localizationIpc.handle.getActive(() => classHolder.storageManager?.getData('app').language || 'en');
  localizationIpc.handle.setActive((id: string, customFont?: string) => {
    classHolder.storageManager?.updateData('app', {
      language: id,
      ...(customFont !== undefined ? {customFont} : {}),
    });
    localizationManager.broadcastLanguageChange(id, customFont);
    return true;
  });
  localizationIpc.handle.openFolder(() => localizationManager.openLocalizationsFolder());
  localizationIpc.handle.importLanguage(() => localizationManager.importLanguageDialog());
}

/**
 * Main-side IPC interface for localization channels.
 */
export const localizationIpc = {
  handle: {
    getAvailable: (callback: () => MainHT<LanguageManifest[]>) =>
      lynxIpc.handle(localizationChannels.getAvailable, callback),
    getTranslations: (callback: (id: string) => MainHT<TranslationDictionary>) =>
      lynxIpc.handle(localizationChannels.getTranslations, callback),
    getActive: (callback: () => MainHT<string>) => lynxIpc.handle(localizationChannels.getActive, callback),
    setActive: (callback: (id: string, customFont?: string) => MainHT<boolean>) =>
      lynxIpc.handle(localizationChannels.setActive, callback),
    openFolder: (callback: () => MainHT<void>) => lynxIpc.handle(localizationChannels.openFolder, callback),
    importLanguage: (callback: () => MainHT<boolean>) => lynxIpc.handle(localizationChannels.importLanguage, callback),
  },
};
