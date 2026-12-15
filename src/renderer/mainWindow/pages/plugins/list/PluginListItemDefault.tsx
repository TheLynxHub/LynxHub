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

export function PluginListItemDefault({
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
        'relative border p-3.5 gap-2.5 transition-colors duration-200 ' +
        (isCompatible
          ? 'bg-surface/60 border-border/60 hover:bg-surface hover:border-border cursor-pointer'
          : 'bg-surface/30 border-border/40 opacity-75') +
        (isSelected
          ? isExtension
            ? ' bg-surface border-accent/70 ring-1 ring-accent/25'
            : ' bg-surface border-LynxPurple/70 ring-1 ring-LynxPurple/25'
          : '')
      }
      key={`${item.metadata.id}_plugin_list_item`}
      onClick={isCompatible ? handleSelect : undefined}>
      {/* Header: Avatar, Title + Installed check, Author */}
      <div className="flex items-start gap-3 min-w-0">
        <Avatar className="size-10 rounded-xl shrink-0 bg-surface-secondary/60">
          <Avatar.Image alt={item.metadata.title} src={getCacheUrl(getPluginIconUrl(item.url))} />
          <Avatar.Fallback className="text-xs font-semibold">{getFallbackString(item.metadata.title)}</Avatar.Fallback>
        </Avatar>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                aria-hidden="true"
                className={`size-1.5 rounded-full shrink-0 ${isExtension ? 'bg-accent' : 'bg-LynxPurple'}`}
              />
              <span className="text-sm font-semibold text-foreground truncate">{item.metadata.title}</span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {foundUnloaded && <UnloadedBadge message={foundUnloaded.message} iconOnly />}
              {foundInstalled && (
                <span
                  title={t('plugins.installed', 'Installed')}
                  className="inline-flex items-center justify-center size-5 rounded-full bg-success/15 text-success">
                  <CheckReadIcon className="size-3.5" />
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 mt-0.5 text-xs text-muted min-w-0">
            <span className="truncate">
              {t('plugins.by', 'By')} <span className="font-medium text-foreground/80">{owner}</span>
            </span>
            {item.downloadsCount !== undefined && (
              <>
                <span className="text-border">•</span>
                <span
                  title={t('plugins.totalDownloads', 'Total downloads')}
                  className="inline-flex items-center gap-0.5 font-JetBrainsMono text-[11px] shrink-0">
                  <DownloadMinimalisticIcon className="size-3 text-muted/75" />
                  <span>{formatNumber(item.downloadsCount).toLowerCase()}</span>
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Description */}
      <p className="text-xs text-muted leading-relaxed line-clamp-2">{item.metadata.description}</p>

      {/* Footer: Version, Platforms, Actions */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/50">
        <div className="flex items-center gap-2 min-w-0">
          <VersionBadge
            isUpgrade={isUpgrade}
            hasUpdate={!!targetUpdate}
            targetVersion={targetVersion}
            currentVersion={currentVersion}
          />
          <PlatformIcons linux={linux} win32={win32} darwin={darwin} />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isCompatible ? (
            <IncompatibleStatus
              onUninstall={handleUninstall}
              reason={item.incompatibleReason}
              foundInstalled={!!foundInstalled}
            />
          ) : (
            <>
              {foundInstalled && !isExtension && <ModuleConfigButton configModal={configModal} />}
              <UpdateButton item={item} isIconOnly />

              {isInstalling && (
                <div className="flex items-center gap-1 text-xs text-muted">
                  <Spinner size="sm" />
                  <span>{t('plugins.installing', 'Installing...')}</span>
                </div>
              )}

              {isUnInstalling && (
                <div className="flex items-center gap-1 text-xs text-warning">
                  <Spinner size="sm" color="warning" />
                  <span>{t('plugins.uninstalling', 'Uninstalling...')}</span>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <InstallProgress pluginUrl={item.url} isInstalling={isInstalling} />
    </Card>
  );
}
export default PluginListItemDefault;
