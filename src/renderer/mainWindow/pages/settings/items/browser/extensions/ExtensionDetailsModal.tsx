import {
  AlertDialog,
  Button,
  Card,
  Chip,
  Input,
  Key,
  Label,
  ListBox,
  Modal,
  ScrollShadow,
  Select,
  Spinner,
  Surface,
  Switch,
  Tabs,
} from '@heroui/react';
import CopyClipboard from '@lynx/components/CopyClipboard';
import DescriptionGrid, {type DescriptionGridItem} from '@lynx/components/DescriptionGrid';
import EmptyStateCard from '@lynx/components/EmptyStateCard';
import LynxSwitch from '@lynx/components/LynxSwitch';
import LynxTooltip from '@lynx/components/LynxTooltip';
import TabAlertDialog from '@lynx/components/TabAlertDialog';
import TabModal from '@lynx/components/TabModal';
import {topToast} from '@lynx/layouts/ToastProviders';
import {useBrowserExtensionsState} from '@lynx/redux/reducers/browserExtensions';
import type {
  BrowserExtensionError,
  BrowserExtensionServiceWorkerStatus,
  BrowserExtensionSiteAccessMode,
  BrowserExtensionSource,
  BrowserExtensionStorageSnapshot,
} from '@lynx_common/types/browserExtensions';
import browserExtensionsIpc from '@lynx_shared/ipc/browserExtensions';
import contextMenuIpc from '@lynx_shared/ipc/contextMenu';
import {useTranslation} from '@lynx_shared/localization';
import {
  AddCircleIcon,
  BoltIcon,
  BugIcon,
  CloudDownloadIcon,
  Code2Icon,
  DangerTriangleIcon,
  DatabaseIcon,
  FolderOpenIcon,
  GlobalIcon,
  KeyboardIcon,
  PinIcon,
  PinOffIcon,
  PlayCircleIcon,
  PuzzleIcon,
  RefreshIcon,
  RestartIcon,
  SettingsIcon,
  ShieldCheckIcon,
  ShieldKeyholeIcon,
  SquareTopDownIcon,
  TrashBin2Icon,
  WindowFrameIcon,
} from '@solar-icons/react/bold-duotone';
import {useCallback, useEffect, useMemo, useState} from 'react';

type DetailsTabKey = 'overview' | 'permissions' | 'diagnostics';
type StorageAreaKey = 'local' | 'sync' | 'session';

type Props = {
  extensionId: string | null;
  onClose: () => void;
};

function getSourceLabel(source: BrowserExtensionSource, t: ReturnType<typeof useTranslation>['t']): string {
  switch (source) {
    case 'chrome-web-store':
      return t('browserExtensions.sources.chromeWebStore', 'Chrome Web Store');
    case 'edge-addons':
      return t('browserExtensions.sources.edgeAddons', 'Edge Add-ons');
    case 'crx':
      return t('browserExtensions.sources.crx', 'CRX Package');
    case 'zip':
      return t('browserExtensions.sources.zip', 'ZIP Archive');
    case 'unpacked':
      return t('browserExtensions.sources.unpacked', 'Unpacked');
  }
}

function getSwStatusColor(status: BrowserExtensionServiceWorkerStatus): 'success' | 'warning' | 'default' {
  if (status === 'running') return 'success';
  if (status === 'starting' || status === 'stopping') return 'warning';
  return 'default';
}

function resolveRelativeExtensionPath(urlOrPath?: string): string {
  if (!urlOrPath) return '';
  if (urlOrPath.startsWith('chrome-extension://')) {
    try {
      const parsed = new URL(urlOrPath);
      return `${parsed.pathname.replace(/^\/+/, '')}${parsed.search}${parsed.hash}`;
    } catch {
      return urlOrPath;
    }
  }
  return urlOrPath.replace(/^\/+/, '');
}

/**
 * Full per-extension details, configuration, permissions, shortcuts, and diagnostics modal.
 */
export default function ExtensionDetailsModal({extensionId, onClose}: Props) {
  const {t, direction} = useTranslation();
  const extensions = useBrowserExtensionsState('extensions');
  const extension = useMemo(() => extensions.find(item => item.id === extensionId) ?? null, [extensions, extensionId]);

  const [activeTab, setActiveTab] = useState<DetailsTabKey>('overview');
  const [siteInput, setSiteInput] = useState('');
  const [isRemoveOpen, setIsRemoveOpen] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const [isReloading, setIsReloading] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isWakingSw, setIsWakingSw] = useState(false);

  const [errors, setErrors] = useState<BrowserExtensionError[]>([]);
  const [isLoadingErrors, setIsLoadingErrors] = useState(false);
  const [storage, setStorage] = useState<BrowserExtensionStorageSnapshot | null>(null);
  const [storageArea, setStorageArea] = useState<StorageAreaKey>('local');
  const [isLoadingStorage, setIsLoadingStorage] = useState(false);

  const isOpen = Boolean(extensionId && extension);

  const refreshErrors = useCallback(async () => {
    if (!extensionId) return;
    setIsLoadingErrors(true);
    try {
      const list = await browserExtensionsIpc.getErrors(extensionId);
      setErrors(list || []);
    } catch (err) {
      console.error('Failed to fetch extension errors:', err);
    } finally {
      setIsLoadingErrors(false);
    }
  }, [extensionId]);

  const refreshStorage = useCallback(async () => {
    if (!extensionId) return;
    setIsLoadingStorage(true);
    try {
      const snapshot = await browserExtensionsIpc.getStorage(extensionId);
      setStorage(snapshot);
    } catch (err) {
      console.error('Failed to fetch extension storage:', err);
      setStorage({local: {}, sync: {}, session: {}});
    } finally {
      setIsLoadingStorage(false);
    }
  }, [extensionId]);

  useEffect(() => {
    if (!extensionId) {
      setActiveTab('overview');
      setSiteInput('');
      setErrors([]);
      setStorage(null);
      return;
    }
    setErrors(extension?.errors ?? []);
  }, [extensionId, extension?.errors]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'diagnostics') return;
    refreshErrors();
    refreshStorage();
  }, [isOpen, activeTab, refreshErrors, refreshStorage]);

  const handleToggleEnabled = useCallback(
    async (enabled: boolean) => {
      if (!extension) return;
      try {
        await browserExtensionsIpc.setEnabled(extension.id, enabled);
      } catch (err) {
        topToast.danger(
          err instanceof Error
            ? err.message
            : t('browserExtensions.errors.toggleFailed', 'Failed to toggle extension state.'),
        );
      }
    },
    [extension, t],
  );

  const handleTogglePinned = useCallback(async () => {
    if (!extension) return;
    try {
      await browserExtensionsIpc.setPinned(extension.id, !extension.pinned);
    } catch (err) {
      topToast.danger(
        err instanceof Error
          ? err.message
          : t('browserExtensions.errors.pinFailed', 'Failed to update toolbar pin state.'),
      );
    }
  }, [extension, t]);

  const handleReload = useCallback(async () => {
    if (!extension) return;
    setIsReloading(true);
    try {
      await browserExtensionsIpc.reload(extension.id);
      topToast.success(t('browserExtensions.toasts.reloaded', 'Extension reloaded.'));
    } catch (err) {
      topToast.danger(
        err instanceof Error ? err.message : t('browserExtensions.errors.reloadFailed', 'Failed to reload extension.'),
      );
    } finally {
      setIsReloading(false);
    }
  }, [extension, t]);

  const handleUpdate = useCallback(async () => {
    if (!extension) return;
    setIsUpdating(true);
    try {
      await browserExtensionsIpc.updateExtension(extension.id);
      topToast.success(t('browserExtensions.toasts.updated', 'Extension updated successfully.'));
    } catch (err) {
      topToast.danger(
        err instanceof Error ? err.message : t('browserExtensions.errors.updateFailed', 'Failed to update extension.'),
      );
    } finally {
      setIsUpdating(false);
    }
  }, [extension, t]);

  const handleRemoveConfirm = useCallback(async () => {
    if (!extension) return;
    setIsRemoving(true);
    try {
      await browserExtensionsIpc.uninstall(extension.id);
      topToast.success(t('browserExtensions.toasts.removed', '{name} removed.', {name: extension.name}));
      setIsRemoveOpen(false);
      onClose();
    } catch (err) {
      topToast.danger(
        err instanceof Error ? err.message : t('browserExtensions.errors.removeFailed', 'Failed to remove extension.'),
      );
    } finally {
      setIsRemoving(false);
    }
  }, [extension, onClose, t]);

  const handleUpdateConfig = useCallback(
    async (patch: Parameters<typeof browserExtensionsIpc.updateConfig>[1]) => {
      if (!extension) return;
      try {
        await browserExtensionsIpc.updateConfig(extension.id, patch);
      } catch (err) {
        topToast.danger(
          err instanceof Error
            ? err.message
            : t('browserExtensions.errors.configFailed', 'Failed to update extension settings.'),
        );
      }
    },
    [extension, t],
  );

  const handleAddAllowedSite = useCallback(async () => {
    if (!extension) return;
    const trimmed = siteInput.trim();
    if (!trimmed) return;
    if (extension.allowedSites.includes(trimmed)) {
      setSiteInput('');
      return;
    }
    await handleUpdateConfig({allowedSites: [...extension.allowedSites, trimmed]});
    setSiteInput('');
  }, [extension, siteInput, handleUpdateConfig]);

  const handleRemoveAllowedSite = useCallback(
    async (pattern: string) => {
      if (!extension) return;
      await handleUpdateConfig({allowedSites: extension.allowedSites.filter(item => item !== pattern)});
    },
    [extension, handleUpdateConfig],
  );

  const handleToggleOptionalPermission = useCallback(
    async (permission: string, granted: boolean) => {
      if (!extension) return;
      const next = granted
        ? Array.from(new Set([...extension.grantedPermissions, permission]))
        : extension.grantedPermissions.filter(p => p !== permission);
      await handleUpdateConfig({grantedPermissions: next});
    },
    [extension, handleUpdateConfig],
  );

  const handleWakeServiceWorker = useCallback(async () => {
    if (!extension) return;
    setIsWakingSw(true);
    try {
      const ok = await browserExtensionsIpc.wakeServiceWorker(extension.id);
      if (ok) {
        topToast.success(t('browserExtensions.toasts.swWoken', 'Service worker started.'));
      } else {
        topToast.warning(t('browserExtensions.toasts.swWakeFailed', 'Could not wake service worker.'));
      }
    } catch (err) {
      topToast.danger(err instanceof Error ? err.message : String(err));
    } finally {
      setIsWakingSw(false);
    }
  }, [extension, t]);

  const handleInspectBackground = useCallback(async () => {
    if (!extension) return;
    try {
      const ok = await browserExtensionsIpc.inspectBackground(extension.id);
      if (!ok) {
        topToast.warning(
          t('browserExtensions.toasts.inspectUnavailable', 'No active background page or service worker to inspect.'),
        );
      }
    } catch (err) {
      topToast.danger(err instanceof Error ? err.message : String(err));
    }
  }, [extension, t]);

  const handleClearErrors = useCallback(async () => {
    if (!extension) return;
    try {
      await browserExtensionsIpc.clearErrors(extension.id);
      setErrors([]);
      topToast.success(t('browserExtensions.toasts.errorsCleared', 'Extension logs cleared.'));
    } catch (err) {
      topToast.danger(err instanceof Error ? err.message : String(err));
    }
  }, [extension, t]);

  const handleClearStorage = useCallback(
    async (area: 'local' | 'sync' | 'session' | 'all') => {
      if (!extension) return;
      try {
        await browserExtensionsIpc.clearStorage(extension.id, area);
        await refreshStorage();
        topToast.success(t('browserExtensions.toasts.storageCleared', 'Extension storage cleared.'));
      } catch (err) {
        topToast.danger(err instanceof Error ? err.message : String(err));
      }
    },
    [extension, refreshStorage, t],
  );

  const handleTriggerCommand = useCallback(
    async (commandName: string) => {
      if (!extension) return;
      try {
        const ok = await browserExtensionsIpc.triggerCommand(extension.id, commandName);
        if (ok) {
          topToast.success(
            t('browserExtensions.toasts.commandTriggered', 'Command "{name}" triggered.', {name: commandName}),
          );
        }
      } catch (err) {
        topToast.danger(err instanceof Error ? err.message : String(err));
      }
    },
    [extension, t],
  );

  const overviewItems = useMemo<DescriptionGridItem[]>(() => {
    if (!extension) return [];
    const items: DescriptionGridItem[] = [
      {
        key: 'id',
        label: t('browserExtensions.details.extensionId', 'Extension ID'),
        content: (
          <div className="flex items-center justify-between gap-x-2">
            <span className="truncate font-JetBrainsMono text-xs text-foreground">{extension.id}</span>
            <CopyClipboard contentToCopy={extension.id} />
          </div>
        ),
      },
      {
        key: 'source',
        label: t('browserExtensions.details.source', 'Source'),
        content: (
          <div className="flex items-center justify-between gap-x-2">
            <span>{getSourceLabel(extension.source, t)}</span>
            {extension.storeUrl && (
              <Button
                size="sm"
                variant="ghost"
                onPress={() => contextMenuIpc.send.rightClickItems.newTab(extension.storeUrl!)}>
                <SquareTopDownIcon className="size-3.5" />
                {t('browserExtensions.details.openStorePage', 'Store Page')}
              </Button>
            )}
          </div>
        ),
      },
      {
        key: 'installPath',
        label: t('browserExtensions.details.installPath', 'Install Path'),
        content: (
          <div className="flex items-center justify-between gap-x-2">
            <span className="truncate font-JetBrainsMono text-xs text-foreground">{extension.installPath}</span>
            <div className="flex shrink-0 items-center gap-x-1">
              <CopyClipboard contentToCopy={extension.installPath} />
              <LynxTooltip content={t('browserExtensions.actions.openFolder', 'Open Folder')}>
                <Button
                  size="sm"
                  variant="ghost"
                  onPress={() => browserExtensionsIpc.openInstallFolder(extension.id)}
                  aria-label={t('browserExtensions.actions.openFolder', 'Open Folder')}
                  isIconOnly>
                  <FolderOpenIcon className="size-4" />
                </Button>
              </LynxTooltip>
            </div>
          </div>
        ),
      },
      {
        key: 'dates',
        label: t('browserExtensions.details.installedUpdated', 'Installed / Updated'),
        content: (
          <span className="text-xs">
            {new Date(extension.installedAt).toLocaleString()} / {new Date(extension.updatedAt).toLocaleString()}
          </span>
        ),
      },
    ];

    if (extension.author) {
      items.push({
        key: 'author',
        label: t('browserExtensions.details.author', 'Author'),
        content: extension.author,
      });
    }

    if (extension.homepageUrl) {
      items.push({
        key: 'homepage',
        label: t('browserExtensions.details.homepage', 'Homepage'),
        content: (
          <Button
            size="sm"
            variant="ghost"
            className="h-auto px-0 text-xs text-accent"
            onPress={() => contextMenuIpc.send.rightClickItems.newTab(extension.homepageUrl!)}>
            <SquareTopDownIcon className="size-3.5" />
            <span className="truncate">{extension.homepageUrl}</span>
          </Button>
        ),
      });
    }

    return items;
  }, [extension, t]);

  const storageJson = useMemo(() => {
    const areaData = storage?.[storageArea] ?? {};
    try {
      return JSON.stringify(areaData, null, 2);
    } catch {
      return '{}';
    }
  }, [storage, storageArea]);

  const isStoreExtension = extension?.source === 'chrome-web-store' || extension?.source === 'edge-addons';
  const popupRelPath = resolveRelativeExtensionPath(extension?.popupUrl);

  return (
    <>
      <TabModal size="cover" isOpen={isOpen} onOpenChange={open => !open && onClose()}>
        {extension && (
          <>
            <Modal.CloseTrigger />
            <Modal.Header className="flex flex-col gap-y-3 border-b border-border/60 pb-3">
              <div className="flex flex-wrap items-center justify-between gap-3 pe-8">
                <div className="flex min-w-0 items-center gap-x-3">
                  <div
                    className={
                      'flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl ' +
                      'border border-border/70 bg-surface-secondary'
                    }>
                    {extension.iconUrl ? (
                      <img alt={extension.name} src={extension.iconUrl} className="size-8 object-contain" />
                    ) : (
                      <PuzzleIcon className="size-6 text-accent" />
                    )}
                  </div>
                  <div className="flex min-w-0 flex-col gap-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Modal.Heading className="truncate text-lg font-semibold text-foreground">
                        {extension.name}
                      </Modal.Heading>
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
                    </div>
                    {extension.description && <p className="text-xs text-muted">{extension.description}</p>}
                  </div>
                </div>

                {/* Header controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <Switch
                    size="sm"
                    isSelected={extension.enabled}
                    onChange={handleToggleEnabled}
                    aria-label={t('browserExtensions.actions.toggleEnabled', 'Enable or disable extension')}>
                    <Switch.Content className="flex items-center gap-x-2">
                      <span className="text-xs font-medium text-muted">
                        {extension.enabled
                          ? t('browserExtensions.status.enabled', 'Enabled')
                          : t('browserExtensions.status.disabled', 'Disabled')}
                      </span>
                      <Switch.Control>
                        <Switch.Thumb />
                      </Switch.Control>
                    </Switch.Content>
                  </Switch>

                  <LynxTooltip
                    content={
                      extension.pinned
                        ? t('browserExtensions.actions.unpin', 'Unpin from toolbar')
                        : t('browserExtensions.actions.pin', 'Pin to toolbar')
                    }>
                    <Button
                      size="sm"
                      onPress={handleTogglePinned}
                      variant={extension.pinned ? 'secondary' : 'ghost'}
                      aria-label={t('browserExtensions.actions.pin', 'Pin to toolbar')}
                      isIconOnly>
                      {extension.pinned ? (
                        <PinOffIcon className="size-4 text-accent" />
                      ) : (
                        <PinIcon className="size-4" />
                      )}
                    </Button>
                  </LynxTooltip>

                  <Button
                    size="sm"
                    variant="secondary"
                    onPress={handleReload}
                    isPending={isReloading}
                    isDisabled={!extension.enabled}>
                    {!isReloading && <RestartIcon className="size-4" />}
                    {t('common.reload', 'Reload')}
                  </Button>

                  {extension.updateAvailable && (
                    <Button size="sm" variant="primary" isPending={isUpdating} onPress={handleUpdate}>
                      {!isUpdating && <CloudDownloadIcon className="size-4" />}
                      {t('browserExtensions.actions.update', 'Update')}
                    </Button>
                  )}

                  <Button size="sm" variant="danger-soft" onPress={() => setIsRemoveOpen(true)}>
                    <TrashBin2Icon className="size-4" />
                    {t('browserExtensions.actions.remove', 'Remove')}
                  </Button>
                </div>
              </div>

              <Tabs
                variant="secondary"
                selectedKey={activeTab}
                onSelectionChange={key => setActiveTab(String(key) as DetailsTabKey)}>
                <Tabs.ListContainer>
                  <Tabs.List aria-label={t('browserExtensions.details.tabsAria', 'Extension details tabs')}>
                    <Tabs.Tab id="overview">
                      <span className="flex items-center gap-x-1.5">
                        <SettingsIcon className="size-4" />
                        <span>{t('browserExtensions.details.tabOverview', 'Overview & Settings')}</span>
                      </span>
                      <Tabs.Indicator />
                    </Tabs.Tab>
                    <Tabs.Tab id="permissions">
                      <span className="flex items-center gap-x-1.5">
                        <ShieldCheckIcon className="size-4" />
                        <span>{t('browserExtensions.details.tabPermissions', 'Permissions & Shortcuts')}</span>
                      </span>
                      <Tabs.Indicator />
                    </Tabs.Tab>
                    <Tabs.Tab id="diagnostics">
                      <span className="flex items-center gap-x-1.5">
                        <BugIcon className="size-4" />
                        <span>{t('browserExtensions.details.tabDiagnostics', 'Developer & Diagnostics')}</span>
                        {errors.length > 0 && (
                          <Chip size="sm" variant="soft" color="danger">
                            {errors.length}
                          </Chip>
                        )}
                      </span>
                      <Tabs.Indicator />
                    </Tabs.Tab>
                  </Tabs.List>
                </Tabs.ListContainer>
              </Tabs>
            </Modal.Header>

            <Modal.Body className="flex-1 overflow-hidden p-0">
              <ScrollShadow className="size-full p-5">
                {extension.loadError && (
                  <Surface
                    className={
                      'mb-4 flex items-start gap-x-2.5 rounded-2xl border border-danger/40 ' +
                      'bg-danger/10 p-3.5 text-danger'
                    }
                    variant="secondary">
                    <DangerTriangleIcon className="mt-0.5 size-4 shrink-0" />
                    <div className="flex flex-col gap-y-0.5">
                      <span className="text-xs font-semibold">
                        {t('browserExtensions.details.loadErrorTitle', 'Extension Load Error')}
                      </span>
                      <span className="font-JetBrainsMono text-xs break-words">{extension.loadError}</span>
                    </div>
                  </Surface>
                )}

                {/* TAB 1: OVERVIEW & SETTINGS */}
                {activeTab === 'overview' && (
                  <div className="flex flex-col gap-y-5">
                    {/* Quick Pages */}
                    <div className="flex flex-wrap items-center gap-2">
                      {extension.hasOptionsPage && (
                        <Button
                          size="sm"
                          variant="primary"
                          isDisabled={!extension.enabled}
                          onPress={() => browserExtensionsIpc.openOptionsPage(extension.id)}>
                          <SettingsIcon className="size-4" />
                          {t('browserExtensions.actions.extensionOptions', 'Extension Options')}
                        </Button>
                      )}
                      {extension.hasPopup && popupRelPath && (
                        <Button
                          size="sm"
                          variant="secondary"
                          isDisabled={!extension.enabled}
                          onPress={() => browserExtensionsIpc.openExtensionPage(extension.id, popupRelPath)}>
                          <WindowFrameIcon className="size-4" />
                          {t('browserExtensions.actions.openPopupInTab', 'Open Popup in Tab')}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="secondary"
                        onPress={() => browserExtensionsIpc.openInstallFolder(extension.id)}>
                        <FolderOpenIcon className="size-4" />
                        {t('browserExtensions.actions.openInstallFolder', 'Open Install Folder')}
                      </Button>
                    </div>

                    <DescriptionGrid
                      columns={2}
                      items={overviewItems}
                      title={t('browserExtensions.details.overviewTitle', 'Extension Information')}
                    />

                    {/* Per-Extension Settings */}
                    <div className="flex flex-col gap-y-3">
                      <h4 className="text-sm font-semibold text-foreground">
                        {t('browserExtensions.details.settingsTitle', 'Extension Settings')}
                      </h4>

                      <LynxSwitch
                        description={t(
                          'browserExtensions.details.allowFileAccessDesc',
                          'Permit this extension to access local file:// pages opened in the browser. ' +
                            'Reloads the extension when changed.',
                        )}
                        enabled={extension.allowFileAccess}
                        icon={<FolderOpenIcon className="size-4 text-accent" />}
                        onEnabledChange={allowFileAccess => handleUpdateConfig({allowFileAccess})}
                        title={t('browserExtensions.details.allowFileAccess', 'Allow access to file URLs')}
                      />

                      <LynxSwitch
                        description={t(
                          'browserExtensions.details.allowInQuickWebDesc',
                          'Enable this extension inside the QuickWeb floating browser window.',
                        )}
                        enabled={extension.allowInQuickWeb}
                        icon={<BoltIcon className="size-4 text-warning" />}
                        onEnabledChange={allowInQuickWeb => handleUpdateConfig({allowInQuickWeb})}
                        title={t('browserExtensions.details.allowInQuickWeb', 'Allow in QuickWeb')}
                      />

                      {isStoreExtension && (
                        <LynxSwitch
                          description={t(
                            'browserExtensions.details.autoUpdateDesc',
                            'Automatically check and install newer versions from the store.',
                          )}
                          enabled={extension.autoUpdate}
                          icon={<CloudDownloadIcon className="size-4 text-accent" />}
                          onEnabledChange={autoUpdate => handleUpdateConfig({autoUpdate})}
                          title={t('browserExtensions.details.autoUpdate', 'Auto-update from store')}
                        />
                      )}

                      {/* Site Access */}
                      <Card variant="secondary" className="border border-border/70">
                        <Card.Content className="flex flex-col gap-y-3 p-4">
                          <div className="flex items-center gap-x-2">
                            <GlobalIcon className="size-4 text-accent" />
                            <span className="text-sm font-semibold text-foreground">
                              {t('browserExtensions.details.siteAccess', 'Site Access')}
                            </span>
                          </div>

                          <Select
                            onChange={(key: Key | null) => {
                              if (!key) return;
                              handleUpdateConfig({siteAccessMode: String(key) as BrowserExtensionSiteAccessMode});
                            }}
                            variant="secondary"
                            value={extension.siteAccessMode}>
                            <Label className="text-xs text-muted">
                              {t(
                                'browserExtensions.details.siteAccessDesc',
                                'Control which websites this extension is allowed to interact with.',
                              )}
                            </Label>
                            <Select.Trigger>
                              <Select.Value />
                              <Select.Indicator />
                            </Select.Trigger>
                            <Select.Popover>
                              <ListBox dir={direction}>
                                <ListBox.Item
                                  id="all"
                                  textValue={t('browserExtensions.details.siteAccessAll', 'On all sites')}>
                                  <ListBox.ItemIndicator />
                                  {t('browserExtensions.details.siteAccessAll', 'On all sites')}
                                </ListBox.Item>
                                <ListBox.Item
                                  id="on-click"
                                  textValue={t('browserExtensions.details.siteAccessOnClick', 'On click')}>
                                  <ListBox.ItemIndicator />
                                  {t('browserExtensions.details.siteAccessOnClick', 'On click')}
                                </ListBox.Item>
                                <ListBox.Item
                                  id="specific"
                                  textValue={t('browserExtensions.details.siteAccessSpecific', 'On specific sites')}>
                                  <ListBox.ItemIndicator />
                                  {t('browserExtensions.details.siteAccessSpecific', 'On specific sites')}
                                </ListBox.Item>
                              </ListBox>
                            </Select.Popover>
                          </Select>

                          {extension.siteAccessMode === 'specific' && (
                            <div className="flex flex-col gap-y-2.5 pt-1">
                              <div className="flex items-center gap-x-2">
                                <Input
                                  onKeyDown={e => {
                                    if (e.key === 'Enter') handleAddAllowedSite();
                                  }}
                                  placeholder={t(
                                    'browserExtensions.details.sitePatternPlaceholder',
                                    'https://example.com/*',
                                  )}
                                  value={siteInput}
                                  variant="secondary"
                                  onChange={e => setSiteInput(e.target.value)}
                                  className="flex-1 font-JetBrainsMono text-xs"
                                />
                                <Button
                                  size="sm"
                                  variant="primary"
                                  isDisabled={!siteInput.trim()}
                                  onPress={handleAddAllowedSite}>
                                  <AddCircleIcon className="size-4" />
                                  {t('common.add', 'Add')}
                                </Button>
                              </div>

                              {extension.allowedSites.length === 0 ? (
                                <p className="text-xs text-muted">
                                  {t(
                                    'browserExtensions.details.noAllowedSites',
                                    'No specific site patterns added yet.',
                                  )}
                                </p>
                              ) : (
                                <div className="flex flex-col gap-y-1.5">
                                  {extension.allowedSites.map(pattern => (
                                    <div
                                      className={
                                        'flex items-center justify-between rounded-xl border border-border/60 ' +
                                        'bg-surface px-3 py-1.5'
                                      }
                                      key={pattern}>
                                      <span className="truncate font-JetBrainsMono text-xs text-foreground">
                                        {pattern}
                                      </span>
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        onPress={() => handleRemoveAllowedSite(pattern)}
                                        aria-label={t('browserExtensions.actions.remove', 'Remove')}
                                        isIconOnly>
                                        <TrashBin2Icon className="size-3.5 text-danger" />
                                      </Button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </Card.Content>
                      </Card>
                    </div>
                  </div>
                )}

                {/* TAB 2: PERMISSIONS & SHORTCUTS */}
                {activeTab === 'permissions' && (
                  <div className="flex flex-col gap-y-5">
                    <DescriptionGrid
                      items={[
                        {
                          key: 'permissions',
                          label: t('browserExtensions.details.declaredPermissions', 'Declared Permissions'),
                          content:
                            extension.permissions.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {extension.permissions.map(perm => (
                                  <Chip size="sm" key={perm} variant="soft" className="font-JetBrainsMono text-xs">
                                    {perm}
                                  </Chip>
                                ))}
                              </div>
                            ) : (
                              <span className="text-xs text-muted">
                                {t('browserExtensions.details.noneDeclared', 'None declared')}
                              </span>
                            ),
                        },
                        {
                          key: 'hostPermissions',
                          label: t('browserExtensions.details.hostPermissions', 'Host Permissions'),
                          content:
                            extension.hostPermissions.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {extension.hostPermissions.map(host => (
                                  <Chip
                                    size="sm"
                                    key={host}
                                    variant="soft"
                                    color="warning"
                                    className="font-JetBrainsMono text-xs">
                                    {host}
                                  </Chip>
                                ))}
                              </div>
                            ) : (
                              <span className="text-xs text-muted">
                                {t('browserExtensions.details.noneDeclared', 'None declared')}
                              </span>
                            ),
                        },
                        {
                          key: 'contentScriptMatches',
                          label: t('browserExtensions.details.contentScripts', 'Content Script Matches'),
                          content:
                            extension.contentScriptMatches.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {extension.contentScriptMatches.map(match => (
                                  <Chip size="sm" key={match} variant="soft" className="font-JetBrainsMono text-xs">
                                    {match}
                                  </Chip>
                                ))}
                              </div>
                            ) : (
                              <span className="text-xs text-muted">
                                {t('browserExtensions.details.noneDeclared', 'None declared')}
                              </span>
                            ),
                        },
                      ]}
                      columns={1}
                      title={t('browserExtensions.details.permissionsTitle', 'Permissions & Host Access')}
                    />

                    {/* Optional Permissions */}
                    {extension.optionalPermissions.length > 0 && (
                      <Card variant="secondary" className="border border-border/70">
                        <Card.Header className="flex flex-row items-center gap-x-2 pb-2">
                          <ShieldKeyholeIcon className="size-4 text-accent" />
                          <Card.Title className="text-sm font-semibold">
                            {t('browserExtensions.details.optionalPermissions', 'Optional Permissions')}
                          </Card.Title>
                        </Card.Header>
                        <Card.Content className="flex flex-col gap-y-2">
                          {extension.optionalPermissions.map(perm => {
                            const isGranted = extension.grantedPermissions.includes(perm);
                            return (
                              <div
                                className={
                                  'flex items-center justify-between rounded-xl border border-border/60 ' +
                                  'bg-surface px-3 py-2'
                                }
                                key={perm}>
                                <span className="font-JetBrainsMono text-xs text-foreground">{perm}</span>
                                <Switch
                                  size="sm"
                                  aria-label={perm}
                                  isSelected={isGranted}
                                  onChange={selected => handleToggleOptionalPermission(perm, selected)}>
                                  <Switch.Content>
                                    <Switch.Control>
                                      <Switch.Thumb />
                                    </Switch.Control>
                                  </Switch.Content>
                                </Switch>
                              </div>
                            );
                          })}
                        </Card.Content>
                      </Card>
                    )}

                    {/* Keyboard Shortcuts (Commands) */}
                    <Card variant="secondary" className="border border-border/70">
                      <Card.Header className="flex flex-row items-center gap-x-2 pb-2">
                        <KeyboardIcon className="size-4 text-accent" />
                        <Card.Title className="text-sm font-semibold">
                          {t('browserExtensions.details.commandsTitle', 'Keyboard Shortcuts')}
                        </Card.Title>
                      </Card.Header>
                      <Card.Content className="flex flex-col gap-y-2">
                        {extension.commands.length === 0 ? (
                          <p className="text-xs text-muted">
                            {t(
                              'browserExtensions.details.noCommands',
                              'This extension does not declare any keyboard shortcuts.',
                            )}
                          </p>
                        ) : (
                          extension.commands.map(cmd => (
                            <div
                              className={
                                'flex flex-wrap items-center justify-between gap-2 rounded-xl border ' +
                                'border-border/60 bg-surface px-3 py-2.5'
                              }
                              key={cmd.name}>
                              <div className="flex min-w-0 flex-col gap-y-0.5">
                                <span className="text-xs font-semibold text-foreground">
                                  {cmd.description || cmd.name}
                                </span>
                                <span className="font-JetBrainsMono text-xs text-muted">{cmd.name}</span>
                              </div>
                              <div className="flex items-center gap-x-2">
                                {cmd.shortcut && (
                                  <Chip size="sm" variant="soft" className="font-JetBrainsMono text-xs">
                                    {cmd.shortcut}
                                  </Chip>
                                )}
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  isDisabled={!extension.enabled}
                                  onPress={() => handleTriggerCommand(cmd.name)}>
                                  <PlayCircleIcon className="size-3.5" />
                                  {t('browserExtensions.actions.trigger', 'Trigger')}
                                </Button>
                              </div>
                            </div>
                          ))
                        )}
                      </Card.Content>
                    </Card>
                  </div>
                )}

                {/* TAB 3: DEVELOPER & DIAGNOSTICS */}
                {activeTab === 'diagnostics' && (
                  <div className="flex flex-col gap-y-5">
                    {/* Background / Service Worker */}
                    <Card variant="secondary" className="border border-border/70">
                      <Card.Content className="flex flex-wrap items-center justify-between gap-3 p-4">
                        <div className="flex flex-col gap-y-1">
                          <div className="flex items-center gap-x-2">
                            <Code2Icon className="size-4 text-accent" />
                            <span className="text-sm font-semibold text-foreground">
                              {t('browserExtensions.details.backgroundTitle', 'Background / Service Worker')}
                            </span>
                            <Chip size="sm" variant="soft" color={getSwStatusColor(extension.serviceWorkerStatus)}>
                              {extension.serviceWorkerStatus}
                            </Chip>
                            {extension.hasBackgroundPage && (
                              <Chip size="sm" variant="soft">
                                {t('browserExtensions.details.backgroundPage', 'Background Page')}
                              </Chip>
                            )}
                          </div>
                          <span className="text-xs text-muted">
                            {t(
                              'browserExtensions.details.backgroundDesc',
                              'Inspect DevTools or wake an idle Manifest V3 service worker.',
                            )}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {extension.serviceWorkerStatus !== 'none' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              isPending={isWakingSw}
                              isDisabled={!extension.enabled}
                              onPress={handleWakeServiceWorker}>
                              {!isWakingSw && <PlayCircleIcon className="size-4" />}
                              {t('browserExtensions.actions.wakeServiceWorker', 'Wake Service Worker')}
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="primary"
                            isDisabled={!extension.enabled}
                            onPress={handleInspectBackground}>
                            <Code2Icon className="size-4" />
                            {t('browserExtensions.actions.inspectBackground', 'Inspect Background / SW')}
                          </Button>
                        </div>
                      </Card.Content>
                    </Card>

                    {/* Errors & Logs */}
                    <Card variant="secondary" className="border border-border/70">
                      <Card.Header className="flex flex-row items-center justify-between gap-2 pb-2">
                        <div className="flex items-center gap-x-2">
                          <BugIcon className="size-4 text-danger" />
                          <Card.Title className="text-sm font-semibold">
                            {t('browserExtensions.details.errorsTitle', 'Errors & Logs')}
                          </Card.Title>
                          {errors.length > 0 && (
                            <Chip size="sm" variant="soft" color="danger">
                              {errors.length}
                            </Chip>
                          )}
                        </div>
                        <div className="flex items-center gap-x-1.5">
                          <Button size="sm" variant="ghost" onPress={refreshErrors} isPending={isLoadingErrors}>
                            {!isLoadingErrors && <RefreshIcon className="size-3.5" />}
                            {t('common.refresh', 'Refresh')}
                          </Button>
                          <Button
                            size="sm"
                            variant="danger-soft"
                            onPress={handleClearErrors}
                            isDisabled={errors.length === 0}>
                            <TrashBin2Icon className="size-3.5" />
                            {t('common.clear', 'Clear')}
                          </Button>
                        </div>
                      </Card.Header>
                      <Card.Content className="flex flex-col gap-y-2">
                        {errors.length === 0 ? (
                          <EmptyStateCard
                            description={t(
                              'browserExtensions.details.noErrors',
                              'No runtime errors or console warnings captured for this extension.',
                            )}
                            bodyClassName="py-6"
                          />
                        ) : (
                          <div className="flex max-h-60 flex-col gap-y-1.5 overflow-y-auto pe-1">
                            {errors.map(err => (
                              <div
                                key={err.id}
                                className="flex flex-col gap-y-1 rounded-xl border border-border/60 bg-surface p-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <Chip
                                    color={
                                      err.level === 'error' ? 'danger' : err.level === 'warning' ? 'warning' : 'default'
                                    }
                                    size="sm"
                                    variant="soft">
                                    {err.level}
                                  </Chip>
                                  <span className="font-JetBrainsMono text-xs text-muted">
                                    {new Date(err.timestamp).toLocaleTimeString()}
                                  </span>
                                </div>
                                <p className="font-JetBrainsMono text-xs break-words text-foreground">{err.message}</p>
                                {err.source && (
                                  <span className="truncate font-JetBrainsMono text-xs text-muted">
                                    {err.source}
                                    {typeof err.line === 'number' ? `:${err.line}` : ''}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </Card.Content>
                    </Card>

                    {/* Storage Inspector */}
                    <Card variant="secondary" className="border border-border/70">
                      <Card.Header className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
                        <div className="flex items-center gap-x-2">
                          <DatabaseIcon className="size-4 text-accent" />
                          <Card.Title className="text-sm font-semibold">
                            {t('browserExtensions.details.storageTitle', 'Storage Inspector')}
                          </Card.Title>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <CopyClipboard contentToCopy={storageJson} />
                          <Button size="sm" variant="ghost" onPress={refreshStorage} isPending={isLoadingStorage}>
                            {!isLoadingStorage && <RefreshIcon className="size-3.5" />}
                            {t('common.refresh', 'Refresh')}
                          </Button>
                          <Button
                            size="sm"
                            variant="danger-soft"
                            isDisabled={!extension.enabled}
                            onPress={() => handleClearStorage(storageArea)}>
                            <TrashBin2Icon className="size-3.5" />
                            {t('browserExtensions.details.clearArea', 'Clear {area}', {area: storageArea})}
                          </Button>
                          <Button
                            size="sm"
                            variant="danger-soft"
                            isDisabled={!extension.enabled}
                            onPress={() => handleClearStorage('all')}>
                            {t('browserExtensions.details.clearAllStorage', 'Clear All')}
                          </Button>
                        </div>
                      </Card.Header>
                      <Card.Content className="flex flex-col gap-y-3">
                        <Tabs
                          variant="secondary"
                          selectedKey={storageArea}
                          onSelectionChange={key => setStorageArea(String(key) as StorageAreaKey)}>
                          <Tabs.ListContainer>
                            <Tabs.List aria-label={t('browserExtensions.details.storageAreasAria', 'Storage areas')}>
                              <Tabs.Tab id="local">
                                local
                                <Tabs.Indicator />
                              </Tabs.Tab>
                              <Tabs.Tab id="sync">
                                sync
                                <Tabs.Indicator />
                              </Tabs.Tab>
                              <Tabs.Tab id="session">
                                session
                                <Tabs.Indicator />
                              </Tabs.Tab>
                            </Tabs.List>
                          </Tabs.ListContainer>
                        </Tabs>

                        {isLoadingStorage ? (
                          <div className="flex items-center justify-center py-8">
                            <Spinner size="md" color="accent" />
                          </div>
                        ) : (
                          <pre
                            className={
                              'max-h-72 overflow-auto rounded-2xl border border-border/60 bg-surface p-3 ' +
                              'font-JetBrainsMono text-xs text-foreground'
                            }>
                            {storageJson}
                          </pre>
                        )}
                      </Card.Content>
                    </Card>
                  </div>
                )}
              </ScrollShadow>
            </Modal.Body>
          </>
        )}
      </TabModal>

      {/* Remove confirmation dialog */}
      <TabAlertDialog size="md" isOpen={isRemoveOpen} onOpenChange={setIsRemoveOpen}>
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
              {name: extension?.name || ''},
            )}
          </p>
        </AlertDialog.Body>
        <AlertDialog.Footer>
          <Button size="sm" variant="tertiary" isDisabled={isRemoving} onPress={() => setIsRemoveOpen(false)}>
            {t('common.cancel', 'Cancel')}
          </Button>
          <Button size="sm" variant="danger" isPending={isRemoving} onPress={handleRemoveConfirm}>
            {t('browserExtensions.actions.remove', 'Remove')}
          </Button>
        </AlertDialog.Footer>
      </TabAlertDialog>
    </>
  );
}
