import SettingsSection from '@lynx/components/SettingsSection';
import {DashboardPage_Icon} from '@lynx_assets/icons/pages';
import {useTranslation} from '@lynx_shared/localization';
import {memo} from 'react';

import Profile_Account from './Account';

export const DashboardProfileId = 'settings_profile_elem';

const DashboardProfile = memo(() => {
  const {t} = useTranslation();
  return (
    <SettingsSection
      id={DashboardProfileId}
      title={t('dashboard.account', 'Account')}
      icon={<DashboardPage_Icon className="size-5" />}>
      <Profile_Account />
      {/*<Profile_Google />*/}
    </SettingsSection>
  );
});

DashboardProfile.displayName = 'DashboardProfile';

export default DashboardProfile;
