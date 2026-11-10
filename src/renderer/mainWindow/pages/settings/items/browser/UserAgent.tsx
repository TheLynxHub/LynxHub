import {Button, Description, Input, Key, Label, ListBox, Select} from '@heroui/react';
import {topToast} from '@lynx/layouts/ToastProviders';
import {AgentTypes} from '@lynx_common/types/ipc';
import browserIpc from '@lynx_shared/ipc/browser';
import storageIpc from '@lynx_shared/ipc/storage';
import {useTranslation} from '@lynx_shared/localization';
import {DisketteIcon} from '@solar-icons/react/bold-duotone';
import {useCallback, useEffect, useState} from 'react';

import SettingsFilterItem from '../../SettingsFilterItem';
import SettingsSearchHighlight from '../../SettingsSearchHighlight';

/**
 * Interface representing a user agent option fetched from the IPC.
 */
interface UserAgentOption {
  id: AgentTypes;
  value: string | undefined;
}

/**
 * Custom hook to manage fetching and updating user agent settings.
 * Synchronizes the visual state and external storage for browser user agent configuration.
 */
function useUserAgentSettings() {
  const {t} = useTranslation();
  const [selectedAgent, setSelectedAgent] = useState<AgentTypes | undefined>('lynxhub');
  const [customValue, setCustomValue] = useState<string>('');
  const [agentDescriptions, setAgentDescriptions] = useState<UserAgentOption[]>([]);

  // Fetch initial configuration on mount
  useEffect(() => {
    let isMounted = true;

    const fetchAgents = async () => {
      try {
        const {userAgent, customUserAgent} = await storageIpc.get('browser');

        if (!isMounted) return;

        setSelectedAgent(userAgent);
        if (userAgent === 'custom' && customUserAgent) {
          setCustomValue(customUserAgent);
        }

        const [lynxhubValue, electronValue, chromeValue, firefoxValue, customAgentValue] = await Promise.all([
          browserIpc.invoke.getUserAgent('lynxhub'),
          browserIpc.invoke.getUserAgent('electron'),
          browserIpc.invoke.getUserAgent('chrome'),
          browserIpc.invoke.getUserAgent('firefox'),
          browserIpc.invoke.getUserAgent('custom'),
        ]);

        if (!isMounted) return;

        setAgentDescriptions([
          {id: 'lynxhub', value: lynxhubValue},
          {id: 'electron', value: electronValue},
          {id: 'chrome', value: chromeValue},
          {id: 'firefox', value: firefoxValue},
          {id: 'custom', value: customAgentValue},
        ]);
      } catch (error) {
        console.error('Failed to resolve user agent values:', error);
      }
    };

    fetchAgents();

    return () => {
      isMounted = false;
    };
  }, []);

  // Handler for agent selection drop down
  const handleAgentSelection = useCallback((key: Key | null) => {
    if (!key || typeof key === 'number') return;

    const value = key as AgentTypes;
    if (!value) return;

    setSelectedAgent(value);

    // If changing to custom, load any previously stored custom agent value
    if (value === 'custom') {
      storageIpc
        .get('browser')
        .then(result => {
          if (result?.customUserAgent) {
            setCustomValue(result.customUserAgent);
          }
        })
        .catch(err => {
          console.error('Failed to load custom user agent:', err);
        });
    }

    // Persist new selection and update live browser context
    storageIpc.update('browser', {userAgent: value});
    browserIpc.send.updateUserAgent();
  }, []);

  // Save changes to the custom text string explicitly
  const saveCustomAgent = useCallback(() => {
    storageIpc.update('browser', {customUserAgent: customValue, userAgent: 'custom'});
    topToast.success(t('settings.browser.userAgent.saveSuccess', 'Custom user agent saved successfully!'));
  }, [customValue]);

  return {
    selectedAgent,
    customValue,
    setCustomValue,
    agentDescriptions,
    handleAgentSelection,
    saveCustomAgent,
  };
}

/**
 * Settings component to configure the user agent mimicking behavior.
 * Lets users switch between basic built-in presets or define their own custom user agent header.
 */
export default function UserAgent() {
  const {t, direction} = useTranslation();
  const {selectedAgent, customValue, setCustomValue, agentDescriptions, handleAgentSelection, saveCustomAgent} =
    useUserAgentSettings();

  const getAgentDescription = (id: AgentTypes) => {
    return agentDescriptions.find(d => d.id === id)?.value || undefined;
  };

  const filterSearchTexts = [
    'User Agent',
    'browser',
    'user agent',
    'lynxhub',
    'electron',
    'chrome',
    'firefox',
    'custom',
    'ua',
    'user agent string',
    'http header',
    'custom user agent',
  ];

  return (
    <SettingsFilterItem searchTexts={filterSearchTexts}>
      <div className="flex flex-col gap-y-2 bg-surface rounded-2xl px-4 py-3">
        <Select variant="secondary" value={selectedAgent} onChange={handleAgentSelection}>
          <Label>
            <SettingsSearchHighlight text={t('settings.browser.userAgent.title', 'User Agent')} />
          </Label>
          <Select.Trigger>
            <Select.Value />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox dir={direction}>
              <ListBox.Item id="lynxhub" textValue="LynxHub (Default)">
                <ListBox.ItemIndicator />
                <div className="flex flex-col">
                  <Label>
                    <SettingsSearchHighlight
                      text={t('settings.browser.userAgent.lynxhubDefault', 'LynxHub (Default)')}
                    />
                  </Label>
                  <Description>
                    <SettingsSearchHighlight text={getAgentDescription('lynxhub')} />
                  </Description>
                </div>
              </ListBox.Item>
              <ListBox.Item id="electron" textValue="Electron">
                <ListBox.ItemIndicator />
                <div className="flex flex-col">
                  <Label>
                    <SettingsSearchHighlight text="Electron" />
                  </Label>
                  <Description>
                    <SettingsSearchHighlight text={getAgentDescription('electron')} />
                  </Description>
                </div>
              </ListBox.Item>
              <ListBox.Item id="chrome" textValue="Chrome">
                <ListBox.ItemIndicator />
                <div className="flex flex-col">
                  <Label>
                    <SettingsSearchHighlight text="Chrome" />
                  </Label>
                  <Description>
                    <SettingsSearchHighlight text={getAgentDescription('chrome')} />
                  </Description>
                </div>
              </ListBox.Item>
              <ListBox.Item id="firefox" textValue="Firefox">
                <ListBox.ItemIndicator />
                <div className="flex flex-col">
                  <Label>
                    <SettingsSearchHighlight text="Firefox" />
                  </Label>
                  <Description>
                    <SettingsSearchHighlight text={getAgentDescription('firefox')} />
                  </Description>
                </div>
              </ListBox.Item>
              <ListBox.Item id="custom" textValue="Custom">
                <ListBox.ItemIndicator />
                <div className="flex flex-col">
                  <Label>
                    <SettingsSearchHighlight text={t('settings.browser.userAgent.custom', 'Custom')} />
                  </Label>
                  <Description>
                    <SettingsSearchHighlight text={getAgentDescription('custom')} />
                  </Description>
                </div>
              </ListBox.Item>
            </ListBox>
          </Select.Popover>
        </Select>

        {selectedAgent === 'custom' && (
          <div className="flex w-full flex-row items-center gap-x-2">
            <Input
              value={customValue}
              onChange={event => setCustomValue(event.target.value)}
              aria-label={t('settings.browser.userAgent.inputAria', 'Custom User Agent Input')}
              placeholder={t('settings.browser.userAgent.inputPlaceholder', 'Enter custom User-Agent string...')}
              fullWidth
            />
            <Button
              size="sm"
              variant="primary"
              className="shrink-0"
              onPress={saveCustomAgent}
              aria-label={t('settings.browser.userAgent.saveAria', 'Save custom user agent')}
              isIconOnly>
              <DisketteIcon />
            </Button>
          </div>
        )}
      </div>
    </SettingsFilterItem>
  );
}
