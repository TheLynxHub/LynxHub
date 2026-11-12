import LynxSwitch from '@lynx/components/LynxSwitch';
import {terminalActions, useTerminalState} from '@lynx/redux/reducers/terminal';
import {AppDispatch} from '@lynx/redux/store';
import {useTranslation} from '@lynx_shared/localization';
import {useCallback} from 'react';
import {useDispatch} from 'react-redux';

import SettingsFilterItem from '../../SettingsFilterItem';

/**
 * Settings component that toggles whether the active command header stays pinned at the top of the terminal while scrolling.
 * Updates the 'stickyScroll' terminal setting in REDUX state.
 */
export default function StickyScroll() {
  const {t} = useTranslation();
  const stickyScroll = useTerminalState('stickyScroll') ?? true;
  const dispatch = useDispatch<AppDispatch>();

  const onEnabledChange = useCallback(
    (value: boolean) => {
      dispatch(terminalActions.setTerminalState({key: 'stickyScroll', value}));
    },
    [dispatch],
  );

  const titleText = t('settings.terminal.stickyScroll.title', 'Sticky Scroll');
  const descriptionText = t(
    'settings.terminal.stickyScroll.desc',
    'Pin the active command header at the top of the terminal while scrolling through long outputs.',
  );

  return (
    <SettingsFilterItem
      searchTexts={[titleText, descriptionText, 'terminal', 'sticky scroll', 'header', 'command', 'pinned']}>
      <LynxSwitch
        title={titleText}
        enabled={stickyScroll}
        description={descriptionText}
        onEnabledChange={onEnabledChange}
      />
    </SettingsFilterItem>
  );
}
