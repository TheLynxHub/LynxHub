import {Description, Key, Label, ListBox, Select} from '@heroui/react';
import {AppDispatch} from '@lynx/redux/store';
import {showRestartModal} from '@lynx/utils';
import storageIpc from '@lynx_shared/ipc/storage';
import {useTranslation} from '@lynx_shared/localization';
import {useCallback, useEffect, useState} from 'react';
import {useDispatch} from 'react-redux';

import SettingsFilterItem from '../../SettingsFilterItem';
import SettingsSearchHighlight from '../../SettingsSearchHighlight';

type AutoplayPolicy =
  'default' | 'no-user-gesture-required' | 'user-gesture-required' | 'document-user-activation-required';

/**
 * Component to configure the media autoplay policy.
 * Saves settings directly to storage via IPC and prompts for application restart.
 */
export default function Autoplay() {
  const {t, direction} = useTranslation();
  const dispatch = useDispatch<AppDispatch>();
  const [selectedKey, setSelectedKey] = useState('default');

  useEffect(() => {
    storageIpc.get('performance').then(data => {
      setSelectedKey(data.autoplayPolicy);
    });
  }, []);

  const onChange = useCallback(
    (key: Key | null) => {
      if (!key || typeof key === 'number') return;

      const value = key as AutoplayPolicy;
      storageIpc.update('performance', {autoplayPolicy: value});
      setSelectedKey(value);
      showRestartModal(
        dispatch,
        t('settings.performance.restartNotice', 'To apply performance changes, please restart the app.'),
      );
    },
    [dispatch],
  );

  const labelText = t('settings.performance.autoplay.title', 'Media Autoplay Policy');
  const descriptionText = t(
    'settings.performance.autoplay.desc',
    'Controls autoplay behavior for audio and video elements in web pages.',
  );

  return (
    <SettingsFilterItem
      searchTexts={[
        labelText,
        descriptionText,
        'autoplay',
        'media',
        'video',
        'audio',
        'sound',
        'media autoplay policy',
        'gesture',
        'playback',
      ]}>
      <Select value={selectedKey} onChange={onChange}>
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
            <ListBox.Item id="default" textValue="Default">
              <ListBox.ItemIndicator />
              <div className="flex flex-col">
                <Label>{t('settings.performance.autoplay.default', 'Default')}</Label>
                <Description>
                  <SettingsSearchHighlight
                    text={t('settings.performance.autoplay.defaultDesc', 'Use browser default autoplay behavior.')}
                  />
                </Description>
              </div>
            </ListBox.Item>
            <ListBox.Item textValue="Allow Autoplay" id="no-user-gesture-required">
              <ListBox.ItemIndicator />
              <div className="flex flex-col">
                <Label>{t('settings.performance.autoplay.allow', 'Allow Autoplay')}</Label>
                <Description>
                  <SettingsSearchHighlight
                    text={t('settings.performance.autoplay.allowDesc', 'Allow autoplay without user interaction.')}
                  />
                </Description>
              </div>
            </ListBox.Item>
            <ListBox.Item id="user-gesture-required" textValue="Require Gesture">
              <ListBox.ItemIndicator />
              <div className="flex flex-col">
                <Label>{t('settings.performance.autoplay.requireGesture', 'Require Gesture')}</Label>
                <Description>
                  <SettingsSearchHighlight
                    text={t(
                      'settings.performance.autoplay.requireGestureDesc',
                      'Require user gesture before playing audio or video.',
                    )}
                  />
                </Description>
              </div>
            </ListBox.Item>
            <ListBox.Item id="document-user-activation-required" textValue="Require user click before playback.">
              <ListBox.ItemIndicator />
              <div className="flex flex-col">
                <Label>{t('settings.performance.autoplay.requireActivation', 'Require Page Activation')}</Label>
                <Description>
                  <SettingsSearchHighlight
                    text={t(
                      'settings.performance.autoplay.requireActivationDesc',
                      'Require page interaction before playback.',
                    )}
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
