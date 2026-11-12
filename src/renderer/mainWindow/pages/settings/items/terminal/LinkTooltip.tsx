import LynxSwitch from '@lynx/components/LynxSwitch';
import {terminalActions, useTerminalState} from '@lynx/redux/reducers/terminal';
import {AppDispatch} from '@lynx/redux/store';
import {useTranslation} from '@lynx_shared/localization';
import {useCallback} from 'react';
import {useDispatch} from 'react-redux';

import SettingsFilterItem from '../../SettingsFilterItem';

/**
 * Settings component that toggles the interactive hover link tooltip popover in the terminal.
 * Updates the 'linkTooltip' terminal setting in REDUX state.
 */
export default function LinkTooltip() {
  const {t} = useTranslation();
  const linkTooltip = useTerminalState('linkTooltip') ?? true;
  const dispatch = useDispatch<AppDispatch>();

  const onEnabledChange = useCallback(
    (value: boolean) => {
      dispatch(terminalActions.setTerminalState({key: 'linkTooltip', value}));
    },
    [dispatch],
  );

  const titleText = t('settings.terminal.linkTooltip.title', 'Link Hover Tooltip');
  const descriptionText = t(
    'settings.terminal.linkTooltip.desc',
    'Show an interactive preview popover with quick actions when hovering over links in the terminal.',
  );

  return (
    <SettingsFilterItem
      searchTexts={[titleText, descriptionText, 'terminal', 'link', 'tooltip', 'hover', 'url', 'popover']}>
      <LynxSwitch
        title={titleText}
        enabled={linkTooltip}
        description={descriptionText}
        onEnabledChange={onEnabledChange}
      />
    </SettingsFilterItem>
  );
}
