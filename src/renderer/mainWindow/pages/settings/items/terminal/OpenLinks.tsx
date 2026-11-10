import LynxSwitch from '@lynx/components/LynxSwitch';
import {terminalActions, useTerminalState} from '@lynx/redux/reducers/terminal';
import {AppDispatch} from '@lynx/redux/store';
import {useTranslation} from '@lynx_shared/localization';
import {useCallback} from 'react';
import {useDispatch} from 'react-redux';

import SettingsFilterItem from '../../SettingsFilterItem';

/**
 * Settings component that toggles whether URLs clicked in the terminal open in a new tab.
 * Updates the 'openLinkNewTab' terminal setting in REDUX state.
 */
export default function OpenLinks() {
  const {t} = useTranslation();
  const openLinkNewTab = useTerminalState('openLinkNewTab');
  const dispatch = useDispatch<AppDispatch>();

  const onEnabledChange = useCallback(
    (value: boolean) => {
      dispatch(terminalActions.setTerminalState({key: 'openLinkNewTab', value}));
    },
    [dispatch],
  );

  const titleText = t('settings.terminal.openLinks.title', 'Open Links in New Tab');
  const descriptionText = t(
    'settings.terminal.openLinks.desc',
    'Allow clicking web links directly in the terminal output.',
  );

  return (
    <SettingsFilterItem
      searchTexts={[
        titleText,
        descriptionText,
        'terminal',
        'open links in new tab',
        'links',
        'url',
        'hyperlinks',
        'middle click',
        'browser tab',
        'clickable links',
      ]}>
      <LynxSwitch
        title={titleText}
        enabled={openLinkNewTab}
        description={descriptionText}
        onEnabledChange={onEnabledChange}
      />
    </SettingsFilterItem>
  );
}
