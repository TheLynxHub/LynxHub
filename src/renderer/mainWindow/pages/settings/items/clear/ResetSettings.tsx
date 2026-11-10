import {Button, ButtonGroup, Popover} from '@heroui/react';
import storageIpc from '@lynx_shared/ipc/storage';
import {useTranslation} from '@lynx_shared/localization';
import {RefreshIcon} from '@solar-icons/react/bold-duotone';
import {useState} from 'react';

import SettingsFilterItem from '../../SettingsFilterItem';
import SettingsSearchHighlight from '../../SettingsSearchHighlight';

export default function ResetSettings() {
  const {t} = useTranslation();
  const [isClearSettingsOpen, setIsClearSettingsOpen] = useState<boolean>(false);

  const reset = () => {
    storageIpc.clear();
    setIsClearSettingsOpen(false);
  };

  const cancel = () => {
    setIsClearSettingsOpen(false);
  };

  const buttonText = t('settings.clear.resetSettings.title', 'Reset Settings (Restart Required)');

  return (
    <SettingsFilterItem
      searchTexts={[
        buttonText,
        'Reset Settings',
        'reset settings',
        'factory reset',
        'restore defaults',
        'clear storage',
        'restart required',
        'reset & restart',
      ]}>
      <Popover isOpen={isClearSettingsOpen} onOpenChange={setIsClearSettingsOpen}>
        <Popover.Trigger>
          <Button variant="danger" fullWidth>
            <RefreshIcon />
            <SettingsSearchHighlight text={buttonText} />
          </Button>
        </Popover.Trigger>
        <Popover.Content>
          <Popover.Arrow />
          <Popover.Dialog className="max-w-90">
            <Popover.Heading>
              <SettingsSearchHighlight
                text={t('settings.clear.resetSettings.confirmTitle', 'Reset Settings Confirmation')}
              />
            </Popover.Heading>
            <p className="mt-1 text-sm text-muted">
              <SettingsSearchHighlight
                text={t(
                  'settings.clear.resetSettings.confirmDesc',
                  'Are you sure you want to reset all LynxHub settings to their default values? ' +
                    'The app will restart immediately.',
                )}
              />
            </p>
            <ButtonGroup className="mt-3" fullWidth>
              <Button size="sm" onPress={reset} variant="danger-soft">
                <RefreshIcon />
                <SettingsSearchHighlight text={t('settings.clear.resetSettings.resetBtn', 'Reset All Settings')} />
              </Button>
              <Button size="sm" onPress={cancel} variant="secondary">
                {t('common.cancel', 'Cancel')}
              </Button>
            </ButtonGroup>
          </Popover.Dialog>
        </Popover.Content>
      </Popover>
    </SettingsFilterItem>
  );
}
