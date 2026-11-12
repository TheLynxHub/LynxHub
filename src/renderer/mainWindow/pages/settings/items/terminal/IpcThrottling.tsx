import LynxSwitch from '@lynx/components/LynxSwitch';
import {terminalActions, useTerminalState} from '@lynx/redux/reducers/terminal';
import {AppDispatch} from '@lynx/redux/store';
import {useTranslation} from '@lynx_shared/localization';
import {useCallback} from 'react';
import {useDispatch} from 'react-redux';

import SettingsFilterItem from '../../SettingsFilterItem';

/**
 * Settings component that toggles 16ms / 200KB IPC batching for terminal output.
 * Updates the 'ipcThrottling' terminal setting in REDUX state.
 */
export default function IpcThrottling() {
  const {t} = useTranslation();
  const ipcThrottling = useTerminalState('ipcThrottling') ?? false;
  const dispatch = useDispatch<AppDispatch>();

  const onEnabledChange = useCallback(
    (value: boolean) => {
      dispatch(terminalActions.setTerminalState({key: 'ipcThrottling', value}));
    },
    [dispatch],
  );

  const titleText = t('settings.terminal.ipcThrottling.title', 'IPC Output Batching (16ms)');
  const descriptionText = t(
    'settings.terminal.ipcThrottling.desc',
    'Batch rapid terminal output into 16ms frames to reduce CPU usage and prevent UI freezes during heavy logs.',
  );

  return (
    <SettingsFilterItem
      searchTexts={[
        titleText,
        descriptionText,
        'terminal',
        'ipc',
        'throttling',
        'batching',
        'databatcher',
        '16ms',
        'performance',
        '60fps',
      ]}>
      <LynxSwitch
        title={titleText}
        enabled={ipcThrottling}
        description={descriptionText}
        onEnabledChange={onEnabledChange}
      />
    </SettingsFilterItem>
  );
}
