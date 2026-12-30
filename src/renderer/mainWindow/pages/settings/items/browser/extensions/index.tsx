import {AlertDialog, Button, Card, Chip, SearchField, Spinner, Surface, Switch, Tabs} from '@heroui/react';
import EmptyStateCard from '@lynx/components/EmptyStateCard';
import LynxSwitch from '@lynx/components/LynxSwitch';
import LynxTooltip from '@lynx/components/LynxTooltip';
import SettingsSection from '@lynx/components/SettingsSection';
import TabAlertDialog from '@lynx/components/TabAlertDialog';
import {topToast} from '@lynx/layouts/ToastProviders';
import {browserExtensionsActions, useBrowserExtensionsState} from '@lynx/redux/reducers/browserExtensions';
import type {AppDispatch} from '@lynx/redux/store';
import type {
  BrowserExtensionInfo,
  BrowserExtensionSource,
  BrowserExtensionsSettings,
} from '@lynx_common/types/browserExtensions';
import browserExtensionsIpc from '@lynx_shared/ipc/browserExtensions';
import {useTranslation} from '@lynx_shared/localization';
import {
  AddCircleIcon,
  BoltIcon,
  BugIcon,
  CloudDownloadIcon,
  Code2Icon,
  DangerTriangleIcon,
  FolderOpenIcon,
  FolderWithFilesIcon,
  PinIcon,
  PinOffIcon,
  PuzzleIcon,
  RefreshIcon,
  RestartIcon,
  SettingsIcon,
  TrashBin2Icon,
  Tuning2Icon,
} from '@solar-icons/react/bold-duotone';
import {memo, useCallback, useEffect, useMemo, useState} from 'react';
import {useDispatch} from 'react-redux';

import SettingsFilterItem from '../../../SettingsFilterItem';
import ExtensionDetailsModal from './ExtensionDetailsModal';
import InstallExtensionModal from './InstallExtensionModal';

export const SettingsBrowserExtensionsId = 'settings_browser_extensions_elem';

type FilterTabKey = 'all' | 'enabled' | 'disabled';

function getSourceLabel(source: BrowserExtensionSource, t: ReturnType<typeof useTranslation>['t']): string {
  switch (source) {
    case 'chrome-web-store':
      return t('browserExtensions.sources.chromeWebStore', 'Chrome Web Store');
    case 'edge-addons':
      return t('browserExtensions.sources.edgeAddons', 'Edge Add-ons');
    case 'crx':
      return t('browserExtensions.sources.crx', 'CRX');
    case 'zip':
      return t('browserExtensions.sources.zip', 'ZIP');
    case 'unpacked':
      return t('browserExtensions.sources.unpacked', 'Unpacked');
  }
}

type CardProps = {
  extension: BrowserExtensionInfo;
  isGlobalEnabled: boolean;
  onToggleEnabled: (id: string, enabled: boolean) => void;
  onTogglePinned: (id: string, pinned: boolean) => void;
  onOpenOptions: (id: string) => void;
  onReload: (id: string) => void;
  onUpdate: (id: string) => void;
  onOpenDetails: (id: string) => void;
  onRequestRemove: (ext: BrowserExtensionInfo) => void;
  reloadingId: string | null;
  updatingId: string | null;
};

const ExtensionCard = memo(function ExtensionCard({
  extension,
  isGlobalEnabled,
  onToggleEnabled,
  onTogglePinned,
  onOpenOptions,
  onReload,
  onUpdate,
  onOpenDetails,
  onRequestRemove,
  reloadingId,
  updatingId,
}: CardProps) {
  const {t} = useTranslation();
  const isReloading = reloadingId === extension.id;
  const isUpdating = updatingId === extension.id;

  return (
    <Card
      className={`border border-border/70 transition-opacity ${
        extension.enabled && isGlobalEnabled ? 'opacity-100' : 'opacity-75'
      }`}
      variant="secondary">
      <Card.Content className="flex flex-col gap-y-3 p-3.5">
        <div className="flex items-start justify-between gap-3">
          {/* Left: Icon + Metadata */}
          <div className="flex min-w-0 flex-1 items-start gap-x-3">
            <div
              className={
                'flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl ' +
                'border border-border/60 bg-surface'
              }>
              {extension.iconUrl ? (
                <img alt={extension.name} src={extension.iconUrl} className="size-7 object-contain" />
              ) : (
                <PuzzleIcon className="size-5 text-accent" />
              )}
            </div>

            <div className="flex min-w-0 flex-1 flex-col gap-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="truncate text-sm font-semibold text-foreground">{extension.name}</span>
                <Chip size="sm" variant="soft">
                  v{extension.version}
                </Chip>
                <Chip size="sm" variant="soft" color="accent">
                  MV{extension.manifestVersion}
                </Chip>
                <Chip size="sm" variant="soft">
                  {getSourceLabel(extension.source, t)}
                </Chip>
                {extension.updateAvailable && (
                  <Chip size="sm" variant="soft" color="warning">
                    {t('browserExtensions.badges.updateAvailable', 'Update v{version}', {
                      version: extension.latestVersion || '',
                    })}
                  </Chip>
                )}
                {extension.loadError && (
                  <LynxTooltip content={extension.loadError}>
                    <Chip size="sm" variant="soft" color="danger">
                      <DangerTriangleIcon className="size-3" />
                      <Chip.Label>{t('browserExtensions.badges.loadError', 'Load Error')}</Chip.Label>
                    </Chip>
                  </LynxTooltip>
                )}
                {extension.errors.length > 0 && (
                  <Chip size="sm" variant="soft" color="danger">
                    <BugIcon className="size-3" />
                    <Chip.Label>{extension.errors.length}</Chip.Label>
                  </Chip>
                )}
              </div>

              {extension.description && <p className="line-clamp-2 text-xs text-muted">{extension.description}</p>}
            </div>
          </div>

          {/* Right: Enable Switch */}
          <div className="flex shrink-0 items-center gap-x-2">
            <Switch
              size="sm"
              isSelected={extension.enabled}
              onChange={enabled => onToggleEnabled(extension.id, enabled)}
              aria-label={t('browserExtensions.actions.toggleExtensionAria', 'Toggle {name}', {name: extension.name})}>
              <Switch.Content>
                <Switch.Control>
                  <Switch.Thumb />
                </Switch.Control>
              </Switch.Content>
            </Switch>
          </div>
        </div>

        {/* Bottom action row */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" variant="secondary" onPress={() => onOpenDetails(extension.id)}>
              <Tuning2Icon className="size-3.5" />
              {t('browserExtensions.actions.detailsSettings', 'Details & Settings')}
            </Button>

            {extension.hasOptionsPage && (
              <Button
                size="sm"
                variant="ghost"
                onPress={() => onOpenOptions(extension.id)}
                isDisabled={!extension.enabled || !isGlobalEnabled}>
                <SettingsIcon className="size-3.5" />
                {t('browserExtensions.actions.options', 'Options')}
              </Button>
            )}

            {extension.updateAvailable && (
              <Button size="sm" variant="primary" isPending={isUpdating} onPress={() => onUpdate(extension.id)}>
                {!isUpdating && <CloudDownloadIcon className="size-3.5" />}
                {t('browserExtensions.actions.update', 'Update')}
              </Button>
            )}
          </div>

          <div className="flex items-center gap-x-1">
            <LynxTooltip
              content={
                extension.pinned
                  ? t('browserExtensions.actions.unpin', 'Unpin from toolbar')
                  : t('browserExtensions.actions.pin', 'Pin to toolbar')
              }>
              <Button
                size="sm"
                variant={extension.pinned ? 'secondary' : 'ghost'}
                onPress={() => onTogglePinned(extension.id, !extension.pinned)}
                aria-label={t('browserExtensions.actions.pin', 'Pin to toolbar')}
                isIconOnly>
                {extension.pinned ? <PinOffIcon className="size-4 text-accent" /> : <PinIcon className="size-4" />}
              </Button>
            </LynxTooltip>

            <LynxTooltip content={t('common.reload', 'Reload')}>
              <Button
                size="sm"
                variant="ghost"
                isPending={isReloading}
                onPress={() => onReload(extension.id)}
                aria-label={t('common.reload', 'Reload')}
                isDisabled={!extension.enabled || !isGlobalEnabled}
                isIconOnly>
                {!isReloading && <RestartIcon className="size-4" />}
              </Button>
            </LynxTooltip>

            <LynxTooltip content={t('browserExtensions.actions.remove', 'Remove')}>
              <Button
                size="sm"
                variant="ghost"
                onPress={() => onRequestRemove(extension)}
                aria-label={t('browserExtensions.actions.remove', 'Remove')}
                isIconOnly>
                <TrashBin2Icon className="size-4 text-danger" />
              </Button>
            </LynxTooltip>
          </div>
        </div>
      </Card.Content>
    </Card>
  );
});

/**
 * Dedicated Settings section for managing Chrome & Microsoft Edge browser extensions.
 */
export default function BrowserExtensionsSettingsSection() {
  const {t} = useTranslation();
  const dispatch = useDispatch<AppDispatch>();

  const extensions = useBrowserExtensionsState('extensions');
  const settings = useBrowserExtensionsState('settings');
  const installProgress = useBrowserExtensionsState('installProgress');
  const pendingManageAction = useBrowserExtensionsState('pendingManageAction');

  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<FilterTabKey>('all');
  const [isInstallOpen, setIsInstallOpen] = useState(false);
  const [detailsExtensionId, setDetailsExtensionId] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<BrowserExtensionInfo | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const [isCheckingUpdates, setIsCheckingUpdates] = useState(false);
  const [isUpdatingAll, setIsUpdatingAll] = useState(false);
  const [isLoadingUnpacked, setIsLoadingUnpacked] = useState(false);
  const [reloadingId, setReloadingId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // React to deep-link navigation requests from Toolbar / Puzzles Menu / QuickWeb
  useEffect(() => {
    if (!pendingManageAction) return;

    const el = document.getElementById(SettingsBrowserExtensionsId);
    el?.scrollIntoView({behavior: 'smooth', block: 'start'});

    if (pendingManageAction.action === 'install') {
      setIsInstallOpen(true);
    } else if (pendingManageAction.action === 'details' && pendingManageAction.extensionId) {
      setDetailsExtensionId(pendingManageAction.extensionId);
    }

    dispatch(browserExtensionsActions.setPendingManageAction(null));
  }, [pendingManageAction, dispatch]);

  const handleUpdateSettings = useCallback(
    async (patch: Partial<BrowserExtensionsSettings>) => {
      const optimistic = {...settings, ...patch};
      dispatch(browserExtensionsActions.setSettings(optimistic));
      try {
        const updated = await browserExtensionsIpc.updateSettings(patch);
        dispatch(browserExtensionsActions.setSettings(updated));
      } catch (err) {
        dispatch(browserExtensionsActions.setSettings(settings));
        topToast.danger(
          err instanceof Error
            ? err.message
            : t('browserExtensions.errors.settingsFailed', 'Failed to update browser extension settings.'),
        );
      }
    },
    [dispatch, settings, t],
  );

  const handleToggleEnabled = useCallback(
    async (id: string, enabled: boolean) => {
      try {
        await browserExtensionsIpc.setEnabled(id, enabled);
      } catch (err) {
        topToast.danger(
          err instanceof Error
            ? err.message
            : t('browserExtensions.errors.toggleFailed', 'Failed to toggle extension state.'),
        );
      }
    },
    [t],
  );

  const handleTogglePinned = useCallback(
    async (id: string, pinned: boolean) => {
      try {
        await browserExtensionsIpc.setPinned(id, pinned);
      } catch (err) {
        topToast.danger(
          err instanceof Error
            ? err.message
            : t('browserExtensions.errors.pinFailed', 'Failed to update toolbar pin state.'),
        );
      }
    },
    [t],
  );

  const handleOpenOptions = useCallback(async (id: string) => {
    try {
      await browserExtensionsIpc.openOptionsPage(id);
    } catch (err) {
      topToast.danger(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const handleReload = useCallback(
    async (id: string) => {
      setReloadingId(id);
      try {
        await browserExtensionsIpc.reload(id);
        topToast.success(t('browserExtensions.toasts.reloaded', 'Extension reloaded.'));
      } catch (err) {
        topToast.danger(
          err instanceof Error
            ? err.message
            : t('browserExtensions.errors.reloadFailed', 'Failed to reload extension.'),
        );
      } finally {
        setReloadingId(null);
      }
    },
    [t],
  );

  const handleUpdateOne = useCallback(
    async (id: string) => {
      setUpdatingId(id);
      try {
        await browserExtensionsIpc.updateExtension(id);
        topToast.success(t('browserExtensions.toasts.updated', 'Extension updated successfully.'));
      } catch (err) {
        topToast.danger(
          err instanceof Error
            ? err.message
            : t('browserExtensions.errors.updateFailed', 'Failed to update extension.'),
        );
      } finally {
        setUpdatingId(null);
      }
    },
    [t],
  );

  const handleCheckUpdates = useCallback(async () => {
    setIsCheckingUpdates(true);
    try {
      const updatedList = await browserExtensionsIpc.checkUpdates();
      const count = updatedList.filter(ext => ext.updateAvailable).length;
      if (count > 0) {
        topToast.info(t('browserExtensions.toasts.updatesFound', '{count} extension update(s) available.', {count}));
      } else {
        topToast.success(t('browserExtensions.toasts.upToDate', 'All browser extensions are up to date.'));
      }
    } catch (err) {
      topToast.danger(
        err instanceof Error
          ? err.message
          : t('browserExtensions.errors.checkUpdatesFailed', 'Failed to check for updates.'),
      );
    } finally {
      setIsCheckingUpdates(false);
    }
  }, [t]);

  const handleUpdateAll = useCallback(async () => {
    setIsUpdatingAll(true);
    try {
      await browserExtensionsIpc.updateAllExtensions();
      topToast.success(t('browserExtensions.toasts.allUpdated', 'All available extension updates installed.'));
    } catch (err) {
      topToast.danger(
        err instanceof Error ? err.message : t('browserExtensions.errors.updateFailed', 'Failed to update extensions.'),
      );
    } finally {
      setIsUpdatingAll(false);
    }
  }, [t]);

  const handleQuickLoadUnpacked = useCallback(async () => {
    setIsLoadingUnpacked(true);
    try {
      const dir = await browserExtensionsIpc.pickUnpackedFolder();
      if (!dir) return;
      const installed = await browserExtensionsIpc.installUnpacked(dir);
      topToast.success(
        t('browserExtensions.install.success', '{name} installed successfully!', {name: installed.name}),
      );
    } catch (err) {
      topToast.danger(
        err instanceof Error
          ? err.message
          : t('browserExtensions.install.failed', 'Failed to install browser extension.'),
      );
    } finally {
      setIsLoadingUnpacked(false);
    }
  }, [t]);

  const handleConfirmRemove = useCallback(async () => {
    if (!removeTarget) return;
    setIsRemoving(true);
    try {
      await browserExtensionsIpc.uninstall(removeTarget.id);
      topToast.success(t('browserExtensions.toasts.removed', '{name} removed.', {name: removeTarget.name}));
      setRemoveTarget(null);
    } catch (err) {
      topToast.danger(
        err instanceof Error ? err.message : t('browserExtensions.errors.removeFailed', 'Failed to remove extension.'),
      );
    } finally {
      setIsRemoving(false);
    }
  }, [removeTarget, t]);

  const enabledCount = useMemo(() => extensions.filter(ext => ext.enabled).length, [extensions]);
  const disabledCount = extensions.length - enabledCount;
  const updatableCount = useMemo(() => extensions.filter(ext => ext.updateAvailable).length, [extensions]);

  const filteredExtensions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return extensions.filter(ext => {
      if (filterTab === 'enabled' && !ext.enabled) return false;
      if (filterTab === 'disabled' && ext.enabled) return false;
      if (!query) return true;
      return (
        ext.name.toLowerCase().includes(query) ||
        ext.description.toLowerCase().includes(query) ||
        ext.id.toLowerCase().includes(query) ||
        ext.source.toLowerCase().includes(query)
      );
    });
  }, [extensions, filterTab, searchQuery]);

  const enableTitle = t('browserExtensions.settings.enableTitle', 'Enable Browser Extensions');
  const enableDesc = t(
    'browserExtensions.settings.enableDesc',
    'Load Chrome and Microsoft Edge extensions in the embedded browser.',
  );
  const autoUpdateTitle = t('browserExtensions.settings.autoUpdateTitle', 'Auto-Update Store Extensions');
  const autoUpdateDesc = t(
    'browserExtensions.settings.autoUpdateDesc',
    'Automatically check for updates from Chrome Web Store and Microsoft Edge Add-ons.',
  );
  const quickWebTitle = t('browserExtensions.settings.quickWebTitle', 'Enable Extensions in QuickWeb');
  const quickWebDesc = t(
    'browserExtensions.settings.quickWebDesc',
    'Run enabled browser extensions inside the QuickWeb floating window.',
  );
  const devModeTitle = t('browserExtensions.settings.devModeTitle', 'Developer Mode');
  const devModeDesc = t(
    'browserExtensions.settings.devModeDesc',
    'Expose quick unpacked extension loading, service worker controls, and inspection shortcuts.',
  );

  const listSearchTexts = useMemo(
    () => [
      'browser extensions',
      'chrome',
      'edge',
      'extension',
      'extensions',
      'crx',
      'zip',
      'addon',
      'web store',
      'unpacked',
      'popup',
      'manifest',
      ...extensions.map(e => e.name),
    ],
    [extensions],
  );

  const activeProgress =
    installProgress && installProgress.stage !== 'done' && installProgress.stage !== 'error' ? installProgress : null;

  return (
    <SettingsSection
      description={t(
        'browserExtensions.settings.sectionDesc',
        'Install and manage Chrome Web Store, Microsoft Edge Add-ons, CRX/ZIP, and unpacked browser extensions.',
      )}
      id={SettingsBrowserExtensionsId}
      icon={<PuzzleIcon className="size-5 text-accent" />}
      title={t('settings.nav.browserExtensions', 'Browser Extensions')}>
      {/* Global settings switches */}
      <SettingsFilterItem
        searchTexts={[enableTitle, enableDesc, 'browser extensions', 'chrome', 'edge', 'addon', 'enable']}>
        <LynxSwitch
          title={enableTitle}
          description={enableDesc}
          enabled={settings.enabled}
          icon={<PuzzleIcon className="size-4 text-accent" />}
          onEnabledChange={enabled => handleUpdateSettings({enabled})}
        />
      </SettingsFilterItem>

      <SettingsFilterItem
        searchTexts={[autoUpdateTitle, autoUpdateDesc, 'auto update', 'store', 'chrome web store', 'edge add-ons']}>
        <LynxSwitch
          title={autoUpdateTitle}
          description={autoUpdateDesc}
          enabled={settings.autoUpdate}
          isDisabled={!settings.enabled}
          icon={<CloudDownloadIcon className="size-4 text-accent" />}
          onEnabledChange={autoUpdate => handleUpdateSettings({autoUpdate})}
        />
      </SettingsFilterItem>

      <SettingsFilterItem searchTexts={[quickWebTitle, quickWebDesc, 'quickweb', 'floating window', 'extensions']}>
        <LynxSwitch
          title={quickWebTitle}
          description={quickWebDesc}
          isDisabled={!settings.enabled}
          enabled={settings.enableInQuickWeb}
          icon={<BoltIcon className="size-4 text-warning" />}
          onEnabledChange={enableInQuickWeb => handleUpdateSettings({enableInQuickWeb})}
        />
      </SettingsFilterItem>

      <SettingsFilterItem
        searchTexts={[
          devModeTitle,
          devModeDesc,
          'developer mode',
          'unpacked',
          'manifest',
          'service worker',
          'inspect',
        ]}>
        <LynxSwitch
          title={devModeTitle}
          description={devModeDesc}
          enabled={settings.developerMode}
          icon={<Code2Icon className="size-4 text-accent" />}
          onEnabledChange={developerMode => handleUpdateSettings({developerMode})}
        />
      </SettingsFilterItem>

      {/* Toolbar & Installed Extensions Management */}
      <SettingsFilterItem searchTexts={listSearchTexts}>
        <div className="flex flex-col gap-y-3 pt-1">
          {/* Action toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="primary" onPress={() => setIsInstallOpen(true)}>
                <AddCircleIcon className="size-4" />
                {t('browserExtensions.actions.installExtension', 'Install Extension')}
              </Button>

              <Button
                size="sm"
                isPending={isLoadingUnpacked}
                onPress={handleQuickLoadUnpacked}
                variant={settings.developerMode ? 'secondary' : 'ghost'}>
                {!isLoadingUnpacked && <FolderWithFilesIcon className="size-4" />}
                {t('browserExtensions.actions.loadUnpacked', 'Load Unpacked')}
              </Button>

              <Button
                size="sm"
                variant="secondary"
                onPress={handleCheckUpdates}
                isPending={isCheckingUpdates}
                isDisabled={extensions.length === 0}>
                {!isCheckingUpdates && <RefreshIcon className="size-4" />}
                {t('browserExtensions.actions.checkUpdates', 'Check for Updates')}
              </Button>

              {updatableCount > 0 && (
                <Button size="sm" variant="primary" isPending={isUpdatingAll} onPress={handleUpdateAll}>
                  {!isUpdatingAll && <CloudDownloadIcon className="size-4" />}
                  {t('browserExtensions.actions.updateAll', 'Update All ({count})', {count: updatableCount})}
                </Button>
              )}
            </div>

            <LynxTooltip content={t('browserExtensions.actions.openExtensionsFolder', 'Open Extensions Folder')}>
              <Button size="sm" variant="ghost" onPress={() => browserExtensionsIpc.openExtensionsFolder()}>
                <FolderOpenIcon className="size-4" />
                <span className="hidden sm:inline">
                  {t('browserExtensions.actions.openExtensionsFolder', 'Open Extensions Folder')}
                </span>
              </Button>
            </LynxTooltip>
          </div>

          {/* Search & Status Filter */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SearchField variant="secondary" value={searchQuery} onChange={setSearchQuery} className="min-w-0 flex-1">
              <SearchField.Group>
                <SearchField.SearchIcon />
                <SearchField.Input
                  spellCheck="false"
                  aria-label={t('browserExtensions.searchPlaceholder', 'Search installed extensions...')}
                  placeholder={t('browserExtensions.searchPlaceholder', 'Search installed extensions...')}
                />
                <SearchField.ClearButton />
              </SearchField.Group>
            </SearchField>

            <Tabs
              selectedKey={filterTab}
              className="w-fit shrink-0"
              onSelectionChange={key => setFilterTab(String(key) as FilterTabKey)}>
              <Tabs.ListContainer>
                <Tabs.List
                  className="w-fit min-w-0!"
                  aria-label={t('browserExtensions.filterAria', 'Filter extensions')}>
                  <Tabs.Tab id="all" className="w-auto shrink-0 whitespace-nowrap">
                    {t('browserExtensions.filter.all', 'All ({count})', {count: extensions.length})}
                    <Tabs.Indicator />
                  </Tabs.Tab>
                  <Tabs.Tab id="enabled" className="w-auto shrink-0 whitespace-nowrap">
                    {t('browserExtensions.filter.enabled', 'Enabled ({count})', {count: enabledCount})}
                    <Tabs.Indicator />
                  </Tabs.Tab>
                  <Tabs.Tab id="disabled" className="w-auto shrink-0 whitespace-nowrap">
                    {t('browserExtensions.filter.disabled', 'Disabled ({count})', {count: disabledCount})}
                    <Tabs.Indicator />
                  </Tabs.Tab>
                </Tabs.List>
              </Tabs.ListContainer>
            </Tabs>
          </div>

          {/* Live Install Progress Banner */}
          {activeProgress && (
            <Surface variant="secondary" className="flex flex-col gap-y-2 rounded-2xl border border-accent/40 p-3">
              <div className="flex items-center justify-between gap-x-2">
                <div className="flex items-center gap-x-2 text-xs font-medium text-foreground">
                  <Spinner size="sm" color="accent" />
                  <span>{activeProgress.message}</span>
                </div>
                {typeof activeProgress.progress === 'number' && (
                  <span className="font-JetBrainsMono text-xs text-muted">{Math.round(activeProgress.progress)}%</span>
                )}
              </div>
              {typeof activeProgress.progress === 'number' && (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-tertiary">
                  <div
                    className="h-full rounded-full bg-accent transition-all duration-200"
                    style={{width: `${Math.max(4, Math.min(100, activeProgress.progress))}%`}}
                  />
                </div>
              )}
            </Surface>
          )}

          {/* Extensions list or empty state */}
          {extensions.length === 0 ? (
            <EmptyStateCard
              description={t(
                'browserExtensions.empty.desc',
                'Install extensions from the Chrome Web Store, Microsoft Edge Add-ons, CRX/ZIP packages, ' +
                  'or unpacked folders.',
              )}
              action={
                <Button size="sm" className="mt-2" variant="primary" onPress={() => setIsInstallOpen(true)}>
                  <AddCircleIcon className="size-4" />
                  {t('browserExtensions.actions.installExtension', 'Install Extension')}
                </Button>
              }
              icon={<PuzzleIcon className="size-10 text-accent/70" />}
              title={t('browserExtensions.empty.title', 'No Browser Extensions Installed')}
            />
          ) : filteredExtensions.length === 0 ? (
            <EmptyStateCard
              description={t(
                'browserExtensions.empty.noMatchesDesc',
                'Try adjusting your search query or filter selection.',
              )}
              bodyClassName="py-8"
              title={t('browserExtensions.empty.noMatches', 'No Matching Extensions')}
            />
          ) : (
            <div className="flex flex-col gap-y-2.5">
              {filteredExtensions.map(ext => (
                <ExtensionCard
                  key={ext.id}
                  extension={ext}
                  onReload={handleReload}
                  updatingId={updatingId}
                  reloadingId={reloadingId}
                  onUpdate={handleUpdateOne}
                  onRequestRemove={setRemoveTarget}
                  onOpenOptions={handleOpenOptions}
                  isGlobalEnabled={settings.enabled}
                  onTogglePinned={handleTogglePinned}
                  onOpenDetails={setDetailsExtensionId}
                  onToggleEnabled={handleToggleEnabled}
                />
              ))}
            </div>
          )}
        </div>
      </SettingsFilterItem>

      {/* Modals */}
      <InstallExtensionModal isOpen={isInstallOpen} onOpenChange={setIsInstallOpen} />

      <ExtensionDetailsModal extensionId={detailsExtensionId} onClose={() => setDetailsExtensionId(null)} />

      <TabAlertDialog
        onOpenChange={open => {
          if (!open && !isRemoving) setRemoveTarget(null);
        }}
        size="md"
        isOpen={Boolean(removeTarget)}>
        <AlertDialog.Header>
          <AlertDialog.Icon status="danger" />
          <AlertDialog.Heading>{t('browserExtensions.remove.title', 'Remove Browser Extension?')}</AlertDialog.Heading>
        </AlertDialog.Header>
        <AlertDialog.Body>
          <p className="text-sm text-muted">
            {t(
              'browserExtensions.remove.message',
              'Are you sure you want to remove "{name}"? Its installed files and configuration will be ' +
                'removed from LynxHub.',
              {name: removeTarget?.name || ''},
            )}
          </p>
        </AlertDialog.Body>
        <AlertDialog.Footer>
          <Button size="sm" variant="tertiary" isDisabled={isRemoving} onPress={() => setRemoveTarget(null)}>
            {t('common.cancel', 'Cancel')}
          </Button>
          <Button size="sm" variant="danger" isPending={isRemoving} onPress={handleConfirmRemove}>
            {t('browserExtensions.actions.remove', 'Remove')}
          </Button>
        </AlertDialog.Footer>
      </TabAlertDialog>
    </SettingsSection>
  );
}
