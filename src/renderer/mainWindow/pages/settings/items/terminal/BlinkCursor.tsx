import LynxSwitch from '@lynx/components/LynxSwitch';
import {terminalActions, useTerminalState} from '@lynx/redux/reducers/terminal';
import {AppDispatch} from '@lynx/redux/store';
import {useTranslation} from '@lynx_shared/localization';
import {useCallback} from 'react';
import {useDispatch} from 'react-redux';

import SettingsFilterItem from '../../SettingsFilterItem';

/**
 * Settings component that toggles whether the terminal cursor should blink.
 * Updates the 'blinkCursor' terminal setting in REDUX state.
 */
export default function BlinkCursor() {
  const {t} = useTranslation();
  const blinkCursor = useTerminalState('blinkCursor');
  const dispatch = useDispatch<AppDispatch>();

  const onEnabledChange = useCallback(
    (value: boolean) => {
      dispatch(terminalActions.setTerminalState({key: 'blinkCursor', value}));
    },
    [dispatch],
  );

  const titleText = t('settings.terminal.blinkCursor.title', 'Blink Cursor');
  const descriptionText = t('settings.terminal.blinkCursor.desc', 'Whether the cursor blinks.');

  return (
    <SettingsFilterItem
      searchTexts={[
        titleText,
        descriptionText,
        'terminal',
        'cursor',
        'blink',
        'blinking cursor',
        'blink cursor',
        'cursor animation',
      ]}>
      <LynxSwitch
        title={titleText}
        enabled={blinkCursor}
        description={descriptionText}
        onEnabledChange={onEnabledChange}
      />
    </SettingsFilterItem>
  );
}
