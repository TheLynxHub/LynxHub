import {Kbd} from '@heroui/react';
import SettingsSection from '@lynx/components/SettingsSection';
import {SettingPage_Icon} from '@lynx_assets/icons/pages';
import {useTranslation} from '@lynx_shared/localization';
import {ShieldIcon, WindowFrameIcon} from '@solar-icons/react/bold-duotone';

import CollectErrors from './CollectErrors';
import Confirm from './Confirm';
import LanguageSetting from './Language';
import NewTabBehaviorSetting from './NewTabBehavior';
import Taskbar from './Taskbar';
import Theme from './Theme';
import TitleName from './TitleName';

export const SettingsGeneralId = 'settings_app_elem';

/**
 * General Settings section component.
 * Aggregates various general application settings like Theme, Taskbar, Language, and Tooltips.
 */
export default function SettingsGeneral() {
  const {t} = useTranslation();

  return (
    <>
      <SettingsSection
        id={SettingsGeneralId}
        title={t('settings.general.title', 'General')}
        icon={<SettingPage_Icon className="size-5" />}>
        <LanguageSetting />
        <Theme />
        <Taskbar />
        <TitleName />
        <CollectErrors />
      </SettingsSection>
      <SettingsSection
        id={SettingsGeneralId}
        icon={<WindowFrameIcon className="size-5" />}
        title={t('settings.general.tabsTitle', 'Tabs')}>
        <NewTabBehaviorSetting />
      </SettingsSection>
      <SettingsSection
        description={
          <span>
            {t('settings.general.confirmationsDesc', 'Hold')}{' '}
            <Kbd className="text-xs">
              <Kbd.Content>CTRL</Kbd.Content>
            </Kbd>{' '}
            {t('settings.general.confirmationsDescSuffix', 'to bypass any of these confirmations.')}
          </span>
        }
        id={SettingsGeneralId}
        icon={<ShieldIcon className="size-5" />}
        title={t('settings.general.confirmationsTitle', 'Confirmations')}>
        <Confirm />
      </SettingsSection>
    </>
  );
}
