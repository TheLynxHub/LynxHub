import SettingsSection from '@lynx/components/SettingsSection';
import {useTranslation} from '@lynx_shared/localization';
import {CardIcon} from '@solar-icons/react/bold-duotone';

import UpdateInterval from './UpdateInterval';

export const SettingsCardId = 'settings_card_elem';

/**
 * Renders the "Card" settings section, containing options
 * for updating and managing dashboard cards.
 */
export default function SettingsCard() {
  const {t} = useTranslation();
  return (
    <SettingsSection
      id={SettingsCardId}
      title={t('settings.nav.card', 'Card')}
      icon={<CardIcon className="size-5" />}
      itemsCenter>
      <UpdateInterval />
    </SettingsSection>
  );
}
