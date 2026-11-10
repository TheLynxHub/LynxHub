import LynxSwitch from '@lynx/components/LynxSwitch';
import storageIpc, {storageUtilsIpc} from '@lynx_shared/ipc/storage';
import {useTranslation} from '@lynx_shared/localization';
import {useEffect, useState} from 'react';

import SettingsFilterItem from '../../SettingsFilterItem';

/**
 * Settings toggle to manage launching the app on system startup.
 */
export default function System() {
  const {t} = useTranslation();
  const [isEnabled, setIsEnabled] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;
    storageIpc.get('app').then(app => {
      if (isMounted) setIsEnabled(app.systemStartup);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const handleEnabledChange = (enabled: boolean) => {
    storageUtilsIpc.send.setSystemStartup(enabled);
    setIsEnabled(enabled);
  };

  const title = t('settings.startup.launchAtStartup', 'Launch on System Startup');
  const description = t(
    'settings.startup.launchAtStartupDesc',
    'Automatically start the app when the system boots up.',
  );

  return (
    <SettingsFilterItem
      searchTexts={[
        title,
        description,
        'system startup',
        'launch on startup',
        'auto start',
        'boot',
        'startup',
        'windows startup',
        'login startup',
        'open on login',
      ]}>
      <LynxSwitch title={title} enabled={isEnabled} description={description} onEnabledChange={handleEnabledChange} />
    </SettingsFilterItem>
  );
}
