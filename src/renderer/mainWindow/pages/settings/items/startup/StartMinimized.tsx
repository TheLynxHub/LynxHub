import LynxSwitch from '@lynx/components/LynxSwitch';
import storageIpc from '@lynx_shared/ipc/storage';
import {useTranslation} from '@lynx_shared/localization';
import {useEffect, useState} from 'react';

import SettingsFilterItem from '../../SettingsFilterItem';

/**
 * Settings toggle to manage launching the app in a minimized state.
 */
export default function StartMinimized() {
  const {t} = useTranslation();
  const [isEnabled, setIsEnabled] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;
    storageIpc.get('app').then(app => {
      if (isMounted) setIsEnabled(app.startMinimized);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const handleEnabledChange = (enabled: boolean) => {
    storageIpc.update('app', {startMinimized: enabled});
    setIsEnabled(enabled);
  };

  const title = t('settings.startup.startMinimized', 'Start Minimized');
  const description = t('settings.startup.startMinimizedDesc', 'Launch the app in a minimized state.');

  return (
    <SettingsFilterItem
      searchTexts={[
        title,
        description,
        'startup',
        'launch minimized',
        'minimize',
        'system tray',
        'taskbar',
        'tray start',
        'silent start',
        'background launch',
      ]}>
      <LynxSwitch title={title} enabled={isEnabled} description={description} onEnabledChange={handleEnabledChange} />
    </SettingsFilterItem>
  );
}
