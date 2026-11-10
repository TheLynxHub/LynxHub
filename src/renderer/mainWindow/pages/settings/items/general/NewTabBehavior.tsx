import {Card, Radio, RadioGroup} from '@heroui/react';
import {settingsActions, useSettingsState} from '@lynx/redux/reducers/settings';
import {AppDispatch} from '@lynx/redux/store';
import {NewTabBehavior} from '@lynx_common/types/storage';
import storageIpc from '@lynx_shared/ipc/storage';
import {useTranslation} from '@lynx_shared/localization';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {useDispatch} from 'react-redux';

import SettingsFilterItem from '../../SettingsFilterItem';
import SettingsSearchHighlight from '../../SettingsSearchHighlight';

/**
 * Settings component to configure focus and activation behavior for newly created tabs.
 */
export default function NewTabBehaviorSetting() {
  const {t} = useTranslation();
  const newTabBehavior = useSettingsState('newTabBehavior');
  const dispatch = useDispatch<AppDispatch>();
  const [selectedBehavior, setSelectedBehavior] = useState<NewTabBehavior>(newTabBehavior);

  useEffect(() => {
    setSelectedBehavior(newTabBehavior);
  }, [newTabBehavior]);

  const handleChange = useCallback(
    (value: string) => {
      const v = value as NewTabBehavior;
      setSelectedBehavior(v);
      dispatch(settingsActions.setSettingsState({key: 'newTabBehavior', value: v}));
      storageIpc.update('app', {newTabBehavior: v});
    },
    [dispatch],
  );

  const title = t('settings.general.newTabBehavior', 'New Tab Behavior');
  const description = t(
    'settings.general.newTabBehaviorDesc',
    'Choose whether newly created tabs and links automatically become active or open in the background',
  );

  const searchTexts = useMemo(
    () => [
      title,
      description,
      'tabs',
      'tab',
      'new tab',
      'new tabs',
      'new tab behavior',
      'open in background',
      'background tab',
      'auto focus',
      'activate new tab',
      'focus new tab',
      'browser tab',
    ],
    [title, description],
  );

  return (
    <SettingsFilterItem searchTexts={searchTexts}>
      <Card>
        <Card.Header>
          <Card.Title>
            <SettingsSearchHighlight text={title} />
          </Card.Title>
          <Card.Description>
            <SettingsSearchHighlight text={description} />
          </Card.Description>
        </Card.Header>

        <Card.Content>
          <RadioGroup variant="secondary" onChange={handleChange} value={selectedBehavior} isRequired>
            <div className="flex flex-col sm:flex-row gap-4 mb-2">
              <Radio value="active" className="mt-0">
                <Radio.Content>
                  <Radio.Control>
                    <Radio.Indicator />
                  </Radio.Control>
                  <SettingsSearchHighlight
                    text={t('settings.general.newTabActive', 'Auto-focus and activate (Default)')}
                  />
                </Radio.Content>
              </Radio>
              <Radio className="mt-0" value="background">
                <Radio.Content>
                  <Radio.Control>
                    <Radio.Indicator />
                  </Radio.Control>
                  <SettingsSearchHighlight text={t('settings.general.newTabBackground', 'Open in background')} />
                </Radio.Content>
              </Radio>
            </div>
          </RadioGroup>
        </Card.Content>
      </Card>
    </SettingsFilterItem>
  );
}
