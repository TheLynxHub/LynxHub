import {Description, Key, Label, ListBox, Select} from '@heroui/react';
import {terminalActions, useTerminalState} from '@lynx/redux/reducers/terminal';
import {AppDispatch} from '@lynx/redux/store';
import {TerminalScrollbarStyle} from '@lynx_common/types/ipc';
import {useTranslation} from '@lynx_shared/localization';
import {useCallback} from 'react';
import {useDispatch} from 'react-redux';

import SettingsFilterItem from '../../SettingsFilterItem';
import SettingsSearchHighlight from '../../SettingsSearchHighlight';

/**
 * Settings component that allows the user to select the terminal scrollbar appearance (Modern or Native).
 * Updates the 'scrollbarStyle' state in REDUX.
 */
export default function ScrollbarStyle() {
  const {t, direction} = useTranslation();
  const scrollbarStyle = useTerminalState('scrollbarStyle') ?? 'modern';
  const dispatch = useDispatch<AppDispatch>();

  const onChange = useCallback(
    (key: Key | null) => {
      if (!key || typeof key === 'number') return;

      const value = key as TerminalScrollbarStyle;
      dispatch(terminalActions.setTerminalState({key: 'scrollbarStyle', value}));
    },
    [dispatch],
  );

  const labelText = t('settings.terminal.scrollbarStyle.title', 'Scrollbar Style');
  const descriptionText = t(
    'settings.terminal.scrollbarStyle.desc',
    'Select between the sleek modern scrollbar or the system native scrollbar.',
  );

  return (
    <SettingsFilterItem
      searchTexts={[
        labelText,
        descriptionText,
        'scrollbar',
        'terminal scrollbar',
        'modern scrollbar',
        'native scrollbar',
        'scroll',
        'bar',
        'thumb',
        'modern',
        'native',
      ]}>
      <Select onChange={onChange} value={scrollbarStyle}>
        <Label>
          <SettingsSearchHighlight text={labelText} />
        </Label>
        <Select.Trigger>
          <Select.Value />
          <Select.Indicator />
        </Select.Trigger>
        <Description>
          <SettingsSearchHighlight text={descriptionText} />
        </Description>
        <Select.Popover>
          <ListBox dir={direction}>
            <ListBox.Item id="modern" textValue="Modern (New)">
              <ListBox.ItemIndicator />
              <div className="flex flex-col">
                <Label>
                  <SettingsSearchHighlight text={t('settings.terminal.scrollbarStyle.modern', 'Modern (New)')} />
                </Label>
                <Description>
                  <SettingsSearchHighlight
                    text={t(
                      'settings.terminal.scrollbarStyle.modernDesc',
                      'Sleek, floating scrollbar with smooth hover effects',
                    )}
                  />
                </Description>
              </div>
            </ListBox.Item>
            <ListBox.Item id="native" textValue="Native">
              <ListBox.ItemIndicator />
              <div className="flex flex-col">
                <Label>
                  <SettingsSearchHighlight text={t('settings.terminal.scrollbarStyle.native', 'Native')} />
                </Label>
                <Description>
                  <SettingsSearchHighlight
                    text={t('settings.terminal.scrollbarStyle.nativeDesc', 'Classic system default scrollbar')}
                  />
                </Description>
              </div>
            </ListBox.Item>
          </ListBox>
        </Select.Popover>
      </Select>
    </SettingsFilterItem>
  );
}
