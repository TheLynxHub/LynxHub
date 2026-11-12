import LynxSwitch from '@lynx/components/LynxSwitch';
import {terminalActions, useTerminalState} from '@lynx/redux/reducers/terminal';
import {AppDispatch} from '@lynx/redux/store';
import {useTranslation} from '@lynx_shared/localization';
import {useCallback} from 'react';
import {useDispatch} from 'react-redux';

import SettingsFilterItem from '../../SettingsFilterItem';

/**
 * Settings component that toggles high/low watermark UI throttling for large terminal output bursts.
 * Updates the 'flowControl' terminal setting in REDUX state.
 */
export default function FlowControl() {
  const {t} = useTranslation();
  const flowControl = useTerminalState('flowControl') ?? true;
  const dispatch = useDispatch<AppDispatch>();

  const onEnabledChange = useCallback(
    (value: boolean) => {
      dispatch(terminalActions.setTerminalState({key: 'flowControl', value}));
    },
    [dispatch],
  );

  const titleText = t('settings.terminal.flowControl.title', 'Output Flow Control');
  const descriptionText = t(
    'settings.terminal.flowControl.desc',
    'Throttle large terminal output bursts using high/low watermarks to keep the UI responsive.',
  );

  return (
    <SettingsFilterItem
      searchTexts={[titleText, descriptionText, 'terminal', 'flow control', 'throttle', 'watermark', 'lag', 'freeze']}>
      <LynxSwitch
        title={titleText}
        enabled={flowControl}
        description={descriptionText}
        onEnabledChange={onEnabledChange}
      />
    </SettingsFilterItem>
  );
}
