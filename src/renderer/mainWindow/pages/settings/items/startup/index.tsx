import SettingsSection from '@lynx/components/SettingsSection';
import {isWin} from '@lynx_common/utils';
import {useTranslation} from '@lynx_shared/localization';
import {HistoryIcon, RocketIcon} from '@solar-icons/react/bold-duotone';

import DisableLoadingAnim from './DisableLoadingAnim';
import LastSize from './LastSize';
import SessionRestore from './SessionRestore';
import StartMaximized from './StartMaximized';
import StartMinimized from './StartMinimized';
import System from './System';

export const SettingsStartupId = 'settings_startup_elem';

/**
 * Settings section for startup configurations.
 */
export default function SettingsStartup() {
  const {t} = useTranslation();

  return (
    <>
      <SettingsSection
        id={SettingsStartupId}
        icon={<RocketIcon className="size-5" />}
        title={t('settings.nav.startup', 'Startup')}>
        {isWin && <System />}
        <LastSize />
        <StartMaximized />
        <StartMinimized />
        <DisableLoadingAnim />
      </SettingsSection>
      <SettingsSection
        id={SettingsStartupId}
        icon={<HistoryIcon className="size-5" />}
        title={t('settings.startup.sessionRestoreTitle', 'Session')}>
        <SessionRestore />
      </SettingsSection>
    </>
  );
}
