import LynxSwitch from '@lynx/components/LynxSwitch';
import {terminalActions, useTerminalState} from '@lynx/redux/reducers/terminal';
import {AppDispatch} from '@lynx/redux/store';
import {useTranslation} from '@lynx_shared/localization';
import {useCallback} from 'react';
import {useDispatch} from 'react-redux';

import SettingsFilterItem from '../../SettingsFilterItem';

/**
 * Settings component that toggles Terminal Stickers (pinned notes, badges, and timers anchored to terminal coordinates).
 * Updates the 'termStickers' terminal setting in REDUX state.
 */
export default function TermStickers() {
  const {t} = useTranslation();
  const termStickers = useTerminalState('termStickers') ?? true;
  const dispatch = useDispatch<AppDispatch>();

  const onEnabledChange = useCallback(
    (value: boolean) => {
      dispatch(terminalActions.setTerminalState({key: 'termStickers', value}));
    },
    [dispatch],
  );

  const titleText = t('settings.terminal.termStickers.title', 'Terminal Stickers');
  const descriptionText = t(
    'settings.terminal.termStickers.desc',
    'Anchor floating badges, timers, and pinned notes to terminal buffer coordinates that scroll with output.',
  );

  return (
    <SettingsFilterItem
      searchTexts={[
        titleText,
        descriptionText,
        'terminal',
        'stickers',
        'termstickers',
        'pin',
        'note',
        'badge',
        'timer',
      ]}>
      <LynxSwitch
        title={titleText}
        enabled={termStickers}
        description={descriptionText}
        onEnabledChange={onEnabledChange}
      />
    </SettingsFilterItem>
  );
}
