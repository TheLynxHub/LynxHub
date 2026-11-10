import {Description, Key, Label, ListBox, Select} from '@heroui/react';
import {CustomRunBehaviorData} from '@lynx_common/types/ipc';
import {useTranslation} from '@lynx_shared/localization';
import {Fragment, useCallback} from 'react';

import {useCustomRunBehavior} from '../hooks/useCustomRunBehavior';
import LaunchConfigSection from '../LaunchConfigSection';
import {UrlCatch} from './UrlCatch';

type TerminalType = CustomRunBehaviorData['terminal'];
type BrowserType = CustomRunBehaviorData['browser'];

type Props = {id: string};
export default function Behavior({id}: Props) {
  const {t, direction} = useTranslation();
  const {behavior, updateBehavior} = useCustomRunBehavior(id);
  const {terminal = 'runScript', browser = 'appBrowser', urlCatch} = behavior;

  const onTerminalChange = useCallback(
    (key: Key | null) => {
      if (!key || typeof key === 'number') return;
      const result = key as TerminalType;
      updateBehavior({terminal: result});
    },
    [updateBehavior],
  );

  const onBrowserChange = useCallback(
    (key: Key | null) => {
      if (!key || typeof key === 'number') return;
      const result = key as BrowserType;
      updateBehavior({browser: result});
    },
    [updateBehavior],
  );

  const onUrlCatchUpdate = useCallback(
    (newUrlCatch: CustomRunBehaviorData['urlCatch']) => {
      updateBehavior({urlCatch: newUrlCatch});
    },
    [updateBehavior],
  );

  return (
    <LaunchConfigSection
      description={t(
        'card.modals.launchBehavior.description',
        'Configure custom startup commands and manage terminal, browser, and URL detection behaviors',
      )}
      customButton={<Fragment />}
      title={t('card.modals.launchBehavior.title', 'Launch Behavior')}>
      <div className="flex flex-col gap-y-4">
        <Select value={terminal} onChange={onTerminalChange} fullWidth>
          <Label>{t('card.modals.launchBehavior.terminalLabel', 'Terminal')}</Label>
          <Select.Trigger>
            <Select.Value>
              {({selectedText}) => {
                return <span>{selectedText}</span>;
              }}
            </Select.Value>
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox dir={direction}>
              <ListBox.Item id="runScript" textValue={t('card.modals.launchBehavior.runScript', 'Run Script')}>
                <div className="flex flex-col">
                  <Label>{t('card.modals.launchBehavior.runScript', 'Run Script')}</Label>
                  <Description>
                    {t('card.modals.launchBehavior.runScriptDesc', 'Execute the designated script (e.g., webui.bat).')}
                  </Description>
                </div>
              </ListBox.Item>
              <ListBox.Item id="empty" textValue={t('card.modals.launchBehavior.emptyTerminal', 'Open Empty Terminal')}>
                <div className="flex flex-col">
                  <Label>{t('card.modals.launchBehavior.emptyTerminal', 'Open Empty Terminal')}</Label>
                  <Description>
                    {t(
                      'card.modals.launchBehavior.emptyTerminalDesc',
                      'Open an empty terminal without executing any commands.',
                    )}
                  </Description>
                </div>
              </ListBox.Item>
            </ListBox>
          </Select.Popover>
          <Description>
            {t(
              'card.modals.launchBehavior.terminalDescription',
              'Configure how the terminal behaves when launching the AI.',
            )}
          </Description>
        </Select>

        <Select value={browser} onChange={onBrowserChange} fullWidth>
          <Label>{t('card.modals.launchBehavior.browserLabel', 'Browser')}</Label>
          <Select.Trigger>
            <Select.Value>
              {({selectedText}) => {
                return <span>{selectedText}</span>;
              }}
            </Select.Value>
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox dir={direction}>
              <ListBox.Item id="appBrowser" textValue={t('card.modals.launchBehavior.appBrowser', 'In-App Browser')}>
                <div className="flex flex-col">
                  <Label>{t('card.modals.launchBehavior.appBrowser', 'In-App Browser')}</Label>
                  <Description>
                    {t(
                      'card.modals.launchBehavior.appBrowserDesc',
                      'Open the web UI using the built-in LynxHub browser.',
                    )}
                  </Description>
                </div>
              </ListBox.Item>
              <ListBox.Item
                id="defaultBrowser"
                textValue={t('card.modals.launchBehavior.defaultBrowser', 'Default Browser')}>
                <div className="flex flex-col">
                  <Label>{t('card.modals.launchBehavior.defaultBrowser', 'Default Browser')}</Label>
                  <Description>
                    {t(
                      'card.modals.launchBehavior.defaultBrowserDesc',
                      'Open the address in your system default browser.',
                    )}
                  </Description>
                </div>
              </ListBox.Item>
            </ListBox>
          </Select.Popover>
          <Description>
            {t(
              'card.modals.launchBehavior.browserDescription',
              'Define what happens when the application detects an address to launch.',
            )}
          </Description>
        </Select>
      </div>

      <UrlCatch value={urlCatch} onUpdate={onUrlCatchUpdate} />
    </LaunchConfigSection>
  );
}
