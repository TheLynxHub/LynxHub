import LynxSwitch from '@lynx/components/LynxSwitch';
import {settingsActions, useSettingsState} from '@lynx/redux/reducers/settings';
import {AppDispatch} from '@lynx/redux/store';
import storageIpc from '@lynx_shared/ipc/storage';
import {useTranslation} from '@lynx_shared/localization';
import {useDispatch} from 'react-redux';

import SettingsFilterItem from '../../SettingsFilterItem';

/**
 * Settings toggle to remember and restore the last window size and position.
 */
export default function LastSize() {
  const {t} = useTranslation();
  const dispatch = useDispatch<AppDispatch>();
  const openLastSize = useSettingsState('openLastSize');

  const handleEnabledChange = (isEnabled: boolean) => {
    storageIpc.update('app', {openLastSize: isEnabled});
    dispatch(settingsActions.setSettingsState({key: 'openLastSize', value: isEnabled}));
  };

  const title = t('settings.startup.lastSize.title', 'Start in Last Window Size and Position');
  const description = t(
    'settings.startup.lastSize.desc',
    'Start the app in the same window size and position as when it was last closed.',
  );

  return (
    <SettingsFilterItem
      searchTexts={[
        title,
        'Start in Last Window Size and Position',
        'start in last window size',
        'last position',
        'startup',
        'window size',
        'window position',
        'window geometry',
        'remember size',
        'window bounds',
      ]}>
      <LynxSwitch
        title={title}
        enabled={openLastSize}
        description={description}
        onEnabledChange={handleEnabledChange}
      />
    </SettingsFilterItem>
  );
}
