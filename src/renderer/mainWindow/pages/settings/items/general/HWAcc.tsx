import LynxSwitch from '@lynx/components/LynxSwitch';
import {settingsActions, useSettingsState} from '@lynx/redux/reducers/settings';
import {AppDispatch} from '@lynx/redux/store';
import storageIpc from '@lynx_shared/ipc/storage';
import {useTranslation} from '@lynx_shared/localization';
import {useCallback} from 'react';
import {useDispatch} from 'react-redux';

import SettingsFilterItem from '../../SettingsFilterItem';

/**
 * Component to toggle hardware acceleration.
 * Synchronizes state with Redux and persists to storage via IPC.
 */
export default function HWAcc() {
  const {t} = useTranslation();
  const dispatch = useDispatch<AppDispatch>();
  const hardwareAcceleration = useSettingsState('hardwareAcceleration');

  const onEnabledChange = useCallback(
    (selected: boolean) => {
      storageIpc.update('app', {hardwareAcceleration: selected});
      dispatch(settingsActions.setSettingsState({key: 'hardwareAcceleration', value: selected}));
    },
    [dispatch],
  );

  const titleText = t('settings.performance.hwAcceleration.title', 'Use Hardware Acceleration');
  const descriptionText = t(
    'settings.performance.hwAcceleration.desc',
    'Enables hardware acceleration to potentially improve performance.' +
      ' If you experience lagging or freezing, try disabling this option.',
  );

  return (
    <SettingsFilterItem
      searchTexts={[
        titleText,
        descriptionText,
        'hardware acceleration',
        'gpu',
        'performance',
        'lag',
        'freeze',
        'hardware',
        'graphics acceleration',
      ]}>
      <LynxSwitch
        description={
          <>
            {t(
              'settings.performance.hwAcceleration.line1',
              'Enables hardware acceleration to potentially improve performance.',
            )}
            <br />
            {t(
              'settings.performance.hwAcceleration.line2',
              'If you experience lagging or freezing, try disabling this option.',
            )}
          </>
        }
        title={titleText}
        enabled={hardwareAcceleration}
        onEnabledChange={onEnabledChange}
      />
    </SettingsFilterItem>
  );
}
