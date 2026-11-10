import LynxSwitch from '@lynx/components/LynxSwitch';
import {terminalActions, useTerminalState} from '@lynx/redux/reducers/terminal';
import {AppDispatch} from '@lynx/redux/store';
import {useTranslation} from '@lynx_shared/localization';
import {useCallback} from 'react';
import {useDispatch} from 'react-redux';

import SettingsFilterItem from '../../SettingsFilterItem';

/**
 * Settings component that allows the user to enable or disable programming font ligatures in the terminal.
 * Updates the 'enableLigatures' state in REDUX.
 */
export default function Ligatures() {
  const {t} = useTranslation();
  const enableLigatures = useTerminalState('enableLigatures');
  const dispatch = useDispatch<AppDispatch>();

  const onEnabledChange = useCallback(
    (value: boolean) => {
      dispatch(terminalActions.setTerminalState({key: 'enableLigatures', value}));
    },
    [dispatch],
  );

  const titleText = t('settings.terminal.ligatures.title', 'Font Ligatures');
  const descriptionText = t('settings.terminal.ligatures.desc', 'Enable programming ligatures.');

  return (
    <SettingsFilterItem
      searchTexts={[
        titleText,
        descriptionText,
        'terminal',
        'ligatures',
        'font',
        'programming',
        'font ligatures',
        'code ligatures',
        'arrows',
      ]}>
      <LynxSwitch
        title={titleText}
        enabled={enableLigatures}
        description={descriptionText}
        onEnabledChange={onEnabledChange}
      />
    </SettingsFilterItem>
  );
}
