import LynxSwitch from '@lynx/components/LynxSwitch';
import {terminalActions, useTerminalState} from '@lynx/redux/reducers/terminal';
import {AppDispatch} from '@lynx/redux/store';
import {useTranslation} from '@lynx_shared/localization';
import {useCallback} from 'react';
import {useDispatch} from 'react-redux';

import SettingsFilterItem from '../../SettingsFilterItem';

/**
 * Settings component that toggles whether line numbers are displayed on the left side of the terminal.
 * Updates the 'lineNumbers' terminal setting in REDUX state.
 */
export default function LineNumbers() {
  const {t} = useTranslation();
  const lineNumbers = useTerminalState('lineNumbers') ?? true;
  const dispatch = useDispatch<AppDispatch>();

  const onEnabledChange = useCallback(
    (value: boolean) => {
      dispatch(terminalActions.setTerminalState({key: 'lineNumbers', value}));
    },
    [dispatch],
  );

  const titleText = t('settings.terminal.lineNumbers.title', 'Line Numbers');
  const descriptionText = t(
    'settings.terminal.lineNumbers.desc',
    'Display line numbers along the left edge of the terminal.',
  );

  return (
    <SettingsFilterItem
      searchTexts={[titleText, descriptionText, 'terminal', 'line numbers', 'gutter', 'rows', 'left']}>
      <LynxSwitch
        title={titleText}
        enabled={lineNumbers}
        description={descriptionText}
        onEnabledChange={onEnabledChange}
      />
    </SettingsFilterItem>
  );
}
