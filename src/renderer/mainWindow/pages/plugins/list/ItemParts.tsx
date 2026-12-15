import {Button, Chip, Tooltip} from '@heroui/react';
import {Linux_Icon, MacOS_Icon, Windows_Icon} from '@lynx_assets/icons';
import {PluginInstalledItem, PluginItem, PluginSyncItem, UnloadedPlugins} from '@lynx_common/types/plugins';
import {useTranslation} from '@lynx_shared/localization';
import {QuestionCircleIcon} from '@solar-icons/react/bold';
import {SettingsMinimalisticIcon, ShieldWarningIcon, TrashBin2Icon} from '@solar-icons/react/bold-duotone';
import {ArrowRightIcon} from '@solar-icons/react/line-duotone';
import {MouseEvent} from 'react';

import ModuleConfigModal from '../ModuleConfigModal';

export interface PluginItemViewProps {
  item: PluginItem;
  isSelected: boolean;
  isExtension: boolean;
  isCompatible: boolean;
  foundInstalled: PluginInstalledItem | undefined;
  foundUnloaded: UnloadedPlugins | undefined;
  linux: boolean;
  win32: boolean;
  darwin: boolean;
  currentVersion: string;
  targetUpdate: PluginSyncItem | undefined;
  isUpgrade: boolean;
  targetVersion?: string;
  isInstalling: boolean;
  isUnInstalling: boolean;
  configModal: {
    isOpen: boolean;
    open: () => void;
    close: () => void;
  };
  handleUninstall: (e?: MouseEvent) => void;
  handleSelect: () => void;
}

export function PlatformIcons({
  linux,
  win32,
  darwin,
  className = 'size-3.5',
}: {
  linux: boolean;
  win32: boolean;
  darwin: boolean;
  className?: string;
}) {
  if (!linux && !win32 && !darwin) return null;

  return (
    <div className="flex items-center gap-x-1 text-muted/75 shrink-0">
      {linux && <Linux_Icon className={className} />}
      {win32 && <Windows_Icon className={className} />}
      {darwin && <MacOS_Icon className={className} />}
    </div>
  );
}

export function VersionBadge({
  currentVersion,
  hasUpdate,
  isUpgrade,
  targetVersion,
  className = '',
}: {
  currentVersion: string;
  hasUpdate: boolean;
  isUpgrade: boolean;
  targetVersion?: string;
  className?: string;
}) {
  if (currentVersion === 'N/A') return null;

  return (
    <span
      className={
        'inline-flex items-center gap-x-1 font-JetBrainsMono text-[11px] text-muted ' +
        `bg-surface-secondary/80 px-1.5 py-0.5 rounded-md border border-border/50 shrink-0 ${className}`
      }>
      <span>{currentVersion}</span>
      {hasUpdate && targetVersion && (
        <>
          <ArrowRightIcon className="size-2.5 shrink-0" />
          <span className={`font-semibold ${isUpgrade ? 'text-success' : 'text-warning'}`}>{targetVersion}</span>
        </>
      )}
    </span>
  );
}

export function UnloadedBadge({message, iconOnly = false}: {message: string; iconOnly?: boolean}) {
  const {t} = useTranslation();

  return (
    <Tooltip delay={300}>
      <Tooltip.Trigger>
        {iconOnly ? (
          <div className="text-warning cursor-help shrink-0 flex items-center">
            <ShieldWarningIcon className="size-4" />
          </div>
        ) : (
          <Chip size="sm" variant="soft" color="warning" className="px-1.5 h-5 text-[11px] gap-1 cursor-help">
            <ShieldWarningIcon className="size-3.5" />
            <span>{t('plugins.unloaded', 'Unloaded')}</span>
          </Chip>
        )}
      </Tooltip.Trigger>
      <Tooltip.Content showArrow>
        <Tooltip.Arrow />
        <p className="text-xs max-w-64 text-wrap">{message}</p>
      </Tooltip.Content>
    </Tooltip>
  );
}

export function ModuleConfigButton({
  configModal,
  iconSize = 'size-3.5',
  buttonSize = 'size-7',
}: {
  configModal: PluginItemViewProps['configModal'];
  iconSize?: string;
  buttonSize?: string;
}) {
  const {t} = useTranslation();

  return (
    <>
      <ModuleConfigModal isOpen={configModal.isOpen} onClose={configModal.close} />
      <Tooltip delay={400}>
        <Tooltip.Trigger>
          <Button
            onClick={e => {
              e.stopPropagation();
              configModal.open();
            }}
            size="sm"
            variant="secondary"
            className={buttonSize}
            aria-label={t('plugins.configureTools', 'Configure Tools')}
            isIconOnly>
            <SettingsMinimalisticIcon className={iconSize} />
          </Button>
        </Tooltip.Trigger>
        <Tooltip.Content showArrow>
          <Tooltip.Arrow />
          <p className="text-xs">{t('plugins.configureTools', 'Configure Tools')}</p>
        </Tooltip.Content>
      </Tooltip>
    </>
  );
}

export function IncompatibleStatus({
  reason,
  foundInstalled,
  onUninstall,
  compact = false,
}: {
  reason?: string;
  foundInstalled: boolean;
  onUninstall: (e?: MouseEvent) => void;
  compact?: boolean;
}) {
  const {t} = useTranslation();

  return (
    <div className="flex items-center gap-x-1.5 shrink-0">
      <Tooltip delay={300}>
        <Tooltip.Trigger>
          <Chip
            size="sm"
            variant="soft"
            color="danger"
            className="px-1.5 h-5 text-[11px] font-medium gap-1 cursor-help">
            <QuestionCircleIcon className="size-3.5 shrink-0" />
            <span>{t('plugins.incompatible', 'Incompatible')}</span>
          </Chip>
        </Tooltip.Trigger>
        <Tooltip.Content className="whitespace-pre" showArrow>
          <Tooltip.Arrow />
          <p className="text-xs text-wrap max-w-sm">{reason}</p>
        </Tooltip.Content>
      </Tooltip>

      {foundInstalled && (
        <Button
          size="sm"
          isIconOnly={compact}
          variant="danger-soft"
          onClick={onUninstall}
          className={compact ? 'size-7' : 'px-2.5 h-7 text-xs font-medium'}>
          <TrashBin2Icon className="size-3.5 shrink-0" />
          {!compact && <span>{t('plugins.uninstall', 'Uninstall')}</span>}
        </Button>
      )}
    </div>
  );
}
