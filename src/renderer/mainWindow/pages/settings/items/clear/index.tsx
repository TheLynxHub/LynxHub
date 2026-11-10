import SettingsSection from '@lynx/components/SettingsSection';
import {useTranslation} from '@lynx_shared/localization';
import {AlbumIcon, TrashBin2Icon} from '@solar-icons/react/bold-duotone';

import ImageCache from './ImageCache';
import ResetSettings from './ResetSettings';

export const SettingsClearId = 'settings_rmv_data_elem';

/**
 * Renders the "Clear" settings section.
 * Provides options to reset application settings, clear caches,
 * and view cache statistics.
 */
export default function SettingsClear() {
  const {t} = useTranslation();
  return (
    <>
      <SettingsSection
        id={SettingsClearId}
        icon={<TrashBin2Icon className="size-5" />}
        title={t('settings.nav.clearData', 'Clear')}
        itemsCenter>
        <ResetSettings />
      </SettingsSection>
      <SettingsSection
        description={t(
          'settings.clear.imageCacheDesc',
          'Image cache stores remote images locally for faster loading. ' +
            'Cache is automatically cleaned periodically based on your settings.',
        )}
        id={SettingsClearId}
        icon={<AlbumIcon className="size-5" />}
        title={t('settings.clear.imageCache', 'Image Cache')}
        itemsCenter>
        <ImageCache />
      </SettingsSection>
    </>
  );
}
