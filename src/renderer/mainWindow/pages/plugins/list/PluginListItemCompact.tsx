import {Avatar, Card, Spinner} from '@heroui/react';
import {formatNumber} from '@lynx/utils';
import {extractGitUrl, getCacheUrl, getFallbackString} from '@lynx_common/utils';
import {getPluginIconUrl} from '@lynx_common/utils/plugins';
import {useTranslation} from '@lynx_shared/localization';
import {DownloadMinimalisticIcon} from '@solar-icons/react/bold-duotone';
import {CheckReadIcon} from '@solar-icons/react/line-duotone';

import {UpdateButton} from '../Elements';
import InstallProgress from './InstallProgress';
import {
  IncompatibleStatus,
  ModuleConfigButton,
  PlatformIcons,
  PluginItemViewProps,
  UnloadedBadge,
  VersionBadge,
} from './ItemParts';

export function PluginListItemCompact({
  item,
  isSelected,
  isExtension,
  isCompatible,
  foundInstalled,
  foundUnloaded,
  linux,
  win32,
  darwin,
  currentVersion,
  targetUpdate,
  isUpgrade,
  targetVersion,
  isInstalling,
  isUnInstalling,
  configModal,
  handleUninstall,
  handleSelect,
}: PluginItemViewProps) {
  const {t} = useTranslation();
  const owner = extractGitUrl(item.url).owner;

  return (
    <Card
      className={
        'relative border px-3 py-2 flex flex-row items-center justify-between gap-x-3 transition-colors duration-200 ' +
        (isCompatible
          ? 'bg-surface/50 border-border/50 hover:bg-surface hover:border-border cursor-pointer'
          : 'bg-surface/30 border-border/30 opacity-70') +
        (isSelected
          ? isExtension
            ? ' bg-surface border-accent/70 ring-1 ring-accent/25'
            : ' bg-surface border-LynxPurple/70 ring-1 ring-LynxPurple/25'
          : '')
      }
      key={`${item.metadata.id}_plugin_compact_item`}
      onClick={isCompatible ? handleSelect : undefined}>
      {/* Left: Avatar, Title, Author & Downloads */}
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <Avatar className="size-7.5 rounded-lg shrink-0 bg-surface-secondary/60">
          <Avatar.Image alt={item.metadata.title} src={getCacheUrl(getPluginIconUrl(item.url))} />
          <Avatar.Fallback className="text-xs font-semibold">{getFallbackString(item.metadata.title)}</Avatar.Fallback>
        </Avatar>

        <div className="flex flex-col min-w-0 leading-tight">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              aria-hidden="true"
              className={`size-1.5 rounded-full shrink-0 ${isExtension ? 'bg-accent' : 'bg-LynxPurple'}`}
            />
            <span className="text-sm font-medium text-foreground truncate">{item.metadata.title}</span>
            {foundInstalled && <CheckReadIcon className="text-success size-3.5 shrink-0" />}
          </div>

          <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-muted min-w-0">
            <span className="truncate">
              {t('plugins.by', 'By')} <span className="font-medium text-foreground/75">{owner}</span>
            </span>
            {item.downloadsCount !== undefined && (
              <>
                <span className="text-border">•</span>
                <span
                  title={t('plugins.totalDownloads', 'Total downloads')}
                  className="inline-flex items-center gap-0.5 font-JetBrainsMono shrink-0">
                  <DownloadMinimalisticIcon className="size-3 text-muted/70" />
                  <span>{formatNumber(item.downloadsCount).toLowerCase()}</span>
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Right: Platforms, Version & Actions */}
      {!isCompatible ? (
        <IncompatibleStatus
          onUninstall={handleUninstall}
          reason={item.incompatibleReason}
          foundInstalled={!!foundInstalled}
          compact
        />
      ) : (
        <div className="flex items-center gap-2 shrink-0">
          <div className="max-sm:hidden">
            <PlatformIcons linux={linux} win32={win32} darwin={darwin} className="size-3" />
          </div>

          <VersionBadge
            isUpgrade={isUpgrade}
            hasUpdate={!!targetUpdate}
            targetVersion={targetVersion}
            currentVersion={currentVersion}
          />

          {foundUnloaded && <UnloadedBadge message={foundUnloaded.message} iconOnly />}

          {foundInstalled && !isExtension && <ModuleConfigButton configModal={configModal} />}

          <UpdateButton item={item} isIconOnly />

          {isInstalling && <Spinner size="sm" className="size-4 shrink-0" />}
          {isUnInstalling && <Spinner size="sm" color="warning" className="size-4 shrink-0" />}
        </div>
      )}

      <InstallProgress pluginUrl={item.url} isInstalling={isInstalling} />
    </Card>
  );
}
export default PluginListItemCompact;
