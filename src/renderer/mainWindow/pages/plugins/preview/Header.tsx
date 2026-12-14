import {Avatar, Button, Label} from '@heroui/react';
import {usePluginsState} from '@lynx/redux/reducers/plugins';
import {formatNumber} from '@lynx/utils';
import {PluginInstalledItem} from '@lynx_common/types/plugins';
import {extractGitUrl, getCacheUrl, getFallbackString} from '@lynx_common/utils';
import {getPluginIconUrl} from '@lynx_common/utils/plugins';
import {useTranslation} from '@lynx_shared/localization';
import AddBreadcrumb_Renderer from '@lynx_shared/sentry/Breadcrumbs';
import {
  BoxMinimalisticIcon,
  CalendarMinimalisticIcon,
  HomeAngle2Icon,
  SquareTopDownIcon,
  UserIcon,
  WidgetAddIcon,
} from '@solar-icons/react/bold-duotone';
import {ArrowRightIcon, DownloadMinimalisticIcon} from '@solar-icons/react/line-duotone';
import {useCallback, useMemo} from 'react';

import PluginActionButtons from './ActionButtons';

/**
 * Props for the {@link PluginPreviewHeader} component.
 */
interface PluginPreviewHeaderProps {
  /** The installed plugin entry if the selected plugin is currently installed, or undefined. */
  installedPlugin: PluginInstalledItem | undefined;
}

/**
 * Header section of the plugin preview panel.
 * Displays plugin metadata (title, version, date, type, owner, homepage link)
 * and exposes action buttons for install/uninstall/update operations.
 */
export default function PluginPreviewHeader({installedPlugin}: PluginPreviewHeaderProps) {
  const {t} = useTranslation();
  const selectedPlugin = usePluginsState('selectedPlugin');
  const syncList = usePluginsState('syncList');

  const {resolvedVersion, releaseDate, isUpgradeAvailable, targetVersion, isInstalled} = useMemo(() => {
    const firstCompatibleVersion = selectedPlugin?.versions.find(v => v.isCompatible);

    const isInstalled = !!installedPlugin;

    const resolvedVersion = installedPlugin?.version || firstCompatibleVersion?.version || 'N/A';
    const syncTarget = syncList.find(item => item.id === selectedPlugin?.metadata.id);
    const isUpgradeAvailable = syncTarget?.type === 'upgrade';
    const targetVersion = syncTarget?.version;
    const releaseDate = selectedPlugin?.changes.find(entry => entry.version === resolvedVersion)?.date || 'N/A';

    return {resolvedVersion, releaseDate, isUpgradeAvailable, targetVersion, isInstalled};
  }, [installedPlugin, selectedPlugin, syncList]);

  const handleOpenHomePage = useCallback(() => {
    AddBreadcrumb_Renderer(`Plugin homepage: id:${selectedPlugin?.metadata.id}`);
    window.open(selectedPlugin?.url);
  }, [selectedPlugin?.metadata.id, selectedPlugin?.url]);

  const pluginOwner = extractGitUrl(selectedPlugin?.url || '').owner;
  const pluginType = selectedPlugin?.metadata.type;
  const pluginIconUrl = getCacheUrl(getPluginIconUrl(selectedPlugin?.url));

  return (
    <div
      className={
        'w-full flex flex-col gap-3 shrink-0 justify-between ' +
        (isInstalled
          ? 'min-[77rem]:flex-row min-[77rem]:items-center'
          : 'min-[53rem]:flex-row min-[53rem]:items-center')
      }>
      <div className="flex items-start gap-3 min-w-0">
        <Avatar className="size-11 rounded-xl shrink-0">
          <Avatar.Image src={pluginIconUrl} alt={selectedPlugin?.metadata.title} />
          {selectedPlugin && (
            <Avatar.Fallback>{getFallbackString(selectedPlugin?.metadata.title || '')}</Avatar.Fallback>
          )}
        </Avatar>

        <div className="flex flex-col min-w-0 gap-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Label className="text-lg font-semibold leading-tight truncate">{selectedPlugin?.metadata.title}</Label>
            <div
              className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md shrink-0 ${
                pluginType === 'extension'
                  ? 'bg-blue-500/10 text-blue-500 dark:bg-blue-500/20 dark:text-blue-400'
                  : 'bg-purple-500/10 text-purple-500 dark:bg-purple-500/20 dark:text-purple-400'
              }`}>
              <WidgetAddIcon className="size-3.5" />
              <span className="capitalize">
                {pluginType === 'module'
                  ? t('plugins.pluginTypeModule', 'Module')
                  : t('plugins.pluginTypeExtension', 'Extension')}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span className="inline-flex items-center gap-1 tracking-tight">
              <BoxMinimalisticIcon className="size-3.5 shrink-0" />
              <span>{resolvedVersion}</span>
              {targetVersion && (
                <>
                  <ArrowRightIcon className="size-2.5" />
                  <span className={isUpgradeAvailable ? 'text-success' : 'text-warning'}>{targetVersion}</span>
                </>
              )}
            </span>

            <span className="inline-flex items-center gap-1">
              <CalendarMinimalisticIcon className="size-3.5 shrink-0" />
              {releaseDate}
            </span>

            {selectedPlugin?.downloadsCount !== undefined && (
              <span className="inline-flex items-center gap-1 font-JetBrainsMono">
                <DownloadMinimalisticIcon className="size-3.5 shrink-0" />
                <span>{formatNumber(selectedPlugin.downloadsCount).toLowerCase()}</span>
              </span>
            )}

            <span className="inline-flex items-center gap-1">
              <UserIcon className="size-3.5 shrink-0" />
              {pluginOwner}
            </span>

            <Button
              size="sm"
              variant="ghost"
              onPress={handleOpenHomePage}
              aria-label={t('plugins.openHomePage', 'Open plugin home page')}
              className="h-6 px-1.5 text-xs text-muted hover:text-foreground gap-x-1">
              <HomeAngle2Icon className="size-3.5" />
              {t('plugins.homePage', 'Home Page')}
              <SquareTopDownIcon className="size-2.5" />
            </Button>
          </div>
        </div>
      </div>

      <PluginActionButtons isInstalled={isInstalled} currentVersion={resolvedVersion} />
    </div>
  );
}
