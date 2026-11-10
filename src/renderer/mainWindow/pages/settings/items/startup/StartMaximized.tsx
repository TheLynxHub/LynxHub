import LynxSwitch from '@lynx/components/LynxSwitch';
import storageIpc from '@lynx_shared/ipc/storage';
import {useTranslation} from '@lynx_shared/localization';
import {useEffect, useState} from 'react';

import SettingsFilterItem from '../../SettingsFilterItem';

/**
 * Settings toggle to manage launching the app in a maximized state.
 */
export default function StartMaximized() {
  const {t} = useTranslation();
  const [isEnabled, setIsEnabled] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;
    storageIpc.get('app').then(app => {
      if (isMounted) setIsEnabled(app.startMaximized);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const handleEnabledChange = (enabled: boolean) => {
    storageIpc.update('app', {startMaximized: enabled});
    setIsEnabled(enabled);
  };

  const title = t('settings.startup.startMaximized', 'Start Maximized');
  const description = t('settings.startup.startMaximizedDesc', 'Launch the app in a maximized state.');

  return (
    <SettingsFilterItem
      searchTexts={[
        title,
        description,
        'startup',
        'launch maximized',
        'maximize window',
        'window size',
        'fullscreen',
        'full window',
        'maximize on open',
      ]}>
      <LynxSwitch title={title} enabled={isEnabled} description={description} onEnabledChange={handleEnabledChange} />
    </SettingsFilterItem>
  );
}
