import LynxSwitch from '@lynx/components/LynxSwitch';
import {terminalActions, useTerminalState} from '@lynx/redux/reducers/terminal';
import {AppDispatch} from '@lynx/redux/store';
import {useTranslation} from '@lynx_shared/localization';
import {useCallback} from 'react';
import {useDispatch} from 'react-redux';

import SettingsFilterItem from '../../SettingsFilterItem';

/**
 * Settings component that toggles whether terminal search matches are highlighted on the scrollbar overview ruler.
 * Updates the 'overviewRulerSearchHighlights' terminal setting in REDUX state.
 */
export default function OverviewRulerSearchHighlights() {
  const {t} = useTranslation();
  const overviewRulerSearchHighlights = useTerminalState('overviewRulerSearchHighlights') ?? true;
  const dispatch = useDispatch<AppDispatch>();

  const onEnabledChange = useCallback(
    (value: boolean) => {
      dispatch(terminalActions.setTerminalState({key: 'overviewRulerSearchHighlights', value}));
    },
    [dispatch],
  );

  const titleText = t('settings.terminal.overviewRulerSearchHighlights.title', 'Scrollbar Search Highlights');
  const descriptionText = t(
    'settings.terminal.overviewRulerSearchHighlights.desc',
    'Highlight terminal search matches directly on the scrollbar overview ruler for quick navigation.',
  );

  return (
    <SettingsFilterItem
      searchTexts={[titleText, descriptionText, 'terminal', 'search', 'scrollbar', 'overview ruler', 'highlights']}>
      <LynxSwitch
        title={titleText}
        description={descriptionText}
        onEnabledChange={onEnabledChange}
        enabled={overviewRulerSearchHighlights}
      />
    </SettingsFilterItem>
  );
}
