import LynxSwitch from '@lynx/components/LynxSwitch';
import {terminalActions, useTerminalState} from '@lynx/redux/reducers/terminal';
import {AppDispatch} from '@lynx/redux/store';
import {useTranslation} from '@lynx_shared/localization';
import {useCallback} from 'react';
import {useDispatch} from 'react-redux';

import SettingsFilterItem from '../../SettingsFilterItem';

/**
 * Settings component that toggles rich file path, IPv4, and CWD-relative linkification in the terminal.
 * Updates the 'richPathLinkifier' terminal setting in REDUX state.
 */
export default function RichPathLinkifier() {
  const {t} = useTranslation();
  const richPathLinkifier = useTerminalState('richPathLinkifier') ?? true;
  const dispatch = useDispatch<AppDispatch>();

  const onEnabledChange = useCallback(
    (value: boolean) => {
      dispatch(terminalActions.setTerminalState({key: 'richPathLinkifier', value}));
    },
    [dispatch],
  );

  const titleText = t('settings.terminal.richPathLinkifier.title', 'Rich Path & URL Linkifier');
  const descriptionText = t(
    'settings.terminal.richPathLinkifier.desc',
    'Detect file paths (including CWD-relative paths with line/column numbers), file URLs, ' +
      'and IPv4 addresses in terminal output so clicking opens them.',
  );

  return (
    <SettingsFilterItem
      searchTexts={[
        titleText,
        descriptionText,
        'terminal',
        'linkifier',
        'path',
        'cwd',
        'url',
        'ipv4',
        'file',
        'links',
      ]}>
      <LynxSwitch
        title={titleText}
        enabled={richPathLinkifier}
        description={descriptionText}
        onEnabledChange={onEnabledChange}
      />
    </SettingsFilterItem>
  );
}
