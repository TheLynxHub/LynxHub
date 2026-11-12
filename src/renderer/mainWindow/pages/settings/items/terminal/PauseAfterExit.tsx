import LynxSwitch from '@lynx/components/LynxSwitch';
import {terminalActions, useTerminalState} from '@lynx/redux/reducers/terminal';
import {AppDispatch} from '@lynx/redux/store';
import {useTranslation} from '@lynx_shared/localization';
import {useCallback} from 'react';
import {useDispatch} from 'react-redux';

import SettingsFilterItem from '../../SettingsFilterItem';

/**
 * Settings component that toggles whether the terminal pauses on non-zero exit codes
 * and waits for a keypress before closing.
 */
export default function PauseAfterExit() {
  const {t} = useTranslation();
  const pauseAfterExit = useTerminalState('pauseAfterExit') ?? true;
  const dispatch = useDispatch<AppDispatch>();

  const onEnabledChange = useCallback(
    (value: boolean) => {
      dispatch(terminalActions.setTerminalState({key: 'pauseAfterExit', value}));
    },
    [dispatch],
  );

  const titleText = t('settings.terminal.pauseAfterExit.title', 'Keep Terminal Open on Failure');
  const descriptionText = t(
    'settings.terminal.pauseAfterExit.desc',
    'Pause and display the exit code when a process exits with a non-zero status, ' +
      'waiting for a keypress before closing.',
  );

  return (
    <SettingsFilterItem
      searchTexts={[
        titleText,
        descriptionText,
        'terminal',
        'pause after exit',
        'keep open',
        'failure',
        'crash',
        'exit code',
        'error',
      ]}>
      <LynxSwitch
        title={titleText}
        enabled={pauseAfterExit}
        description={descriptionText}
        onEnabledChange={onEnabledChange}
      />
    </SettingsFilterItem>
  );
}
