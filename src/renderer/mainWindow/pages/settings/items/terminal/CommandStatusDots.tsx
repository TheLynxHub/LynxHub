import LynxSwitch from '@lynx/components/LynxSwitch';
import {terminalActions, useTerminalState} from '@lynx/redux/reducers/terminal';
import {AppDispatch} from '@lynx/redux/store';
import {useTranslation} from '@lynx_shared/localization';
import {useCallback} from 'react';
import {useDispatch} from 'react-redux';

import SettingsFilterItem from '../../SettingsFilterItem';

/**
 * Settings component that toggles whether command gutter status dots are displayed in the terminal.
 * Updates the 'commandStatusDots' terminal setting in REDUX state.
 */
export default function CommandStatusDots() {
  const {t} = useTranslation();
  const commandStatusDots = useTerminalState('commandStatusDots') ?? true;
  const dispatch = useDispatch<AppDispatch>();

  const onEnabledChange = useCallback(
    (value: boolean) => {
      dispatch(terminalActions.setTerminalState({key: 'commandStatusDots', value}));
    },
    [dispatch],
  );

  const titleText = t('settings.terminal.commandStatusDots.title', 'Command Status Dots');
  const descriptionText = t(
    'settings.terminal.commandStatusDots.desc',
    'Show live running, success, failed, and cancelled status indicators in the terminal gutter.',
  );

  return (
    <SettingsFilterItem
      searchTexts={[
        titleText,
        descriptionText,
        'terminal',
        'status dots',
        'command status',
        'gutter',
        'decorations',
        'exit code',
        'indicators',
      ]}>
      <LynxSwitch
        title={titleText}
        enabled={commandStatusDots}
        description={descriptionText}
        onEnabledChange={onEnabledChange}
      />
    </SettingsFilterItem>
  );
}
