import {Button, Card, Chip, Input, Key, Label, Modal, Spinner, Surface, Tabs, TextField} from '@heroui/react';
import {SiChromewebstore} from '@icons-pack/react-simple-icons';
import TabModal from '@lynx/components/TabModal';
import {topToast} from '@lynx/layouts/ToastProviders';
import {useBrowserExtensionsState} from '@lynx/redux/reducers/browserExtensions';
import type {BrowserExtensionInfo, BrowserExtensionStorePreview} from '@lynx_common/types/browserExtensions';
import browserExtensionsIpc from '@lynx_shared/ipc/browserExtensions';
import contextMenuIpc from '@lynx_shared/ipc/contextMenu';
import {useTranslation} from '@lynx_shared/localization';
import {
  ArchiveDownIcon,
  CloseCircleIcon,
  CloudDownloadIcon,
  DangerTriangleIcon,
  FolderOpenIcon,
  FolderWithFilesIcon,
  GlobalIcon,
  MagnifierIcon,
  PuzzleIcon,
  SquareTopDownIcon,
} from '@solar-icons/react/bold-duotone';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';

type InstallTabKey = 'chrome-web-store' | 'edge-addons' | 'file' | 'unpacked';

type Props = {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onInstalled?: (extension: BrowserExtensionInfo) => void;
};

const EXTENSION_ID_PATTERN = /^[a-p]{32}$/i;
const EDGE_STORE_URL_PATTERN = /microsoftedge\.microsoft\.com\/addons\/detail\/[^/]+\/([a-p]{32})/i;
const CWS_URL_PATTERN =
  /(?:chromewebstore\.google\.com|chrome\.google\.com\/webstore)\/detail\/(?:[^/]+\/)?([a-p]{32})/i;

function looksLikeEdgeInput(raw: string): boolean {
  const trimmed = raw.trim();
  return EXTENSION_ID_PATTERN.test(trimmed) || EDGE_STORE_URL_PATTERN.test(trimmed);
}

function looksLikeChromeInput(raw: string): boolean {
  const trimmed = raw.trim();
  return EXTENSION_ID_PATTERN.test(trimmed) || CWS_URL_PATTERN.test(trimmed);
}

/**
 * Tab-scoped modal for installing Chrome/Edge browser extensions from 4 sources:
 * Chrome Web Store, Microsoft Edge Add-ons, local CRX/ZIP archives, or unpacked folders.
 */
export default function InstallExtensionModal({isOpen, onOpenChange, onInstalled}: Props) {
  const {t} = useTranslation();
  const installProgress = useBrowserExtensionsState('installProgress');

  const [activeTab, setActiveTab] = useState<InstallTabKey>('chrome-web-store');
  const [chromeInput, setChromeInput] = useState('');
  const [edgeInput, setEdgeInput] = useState('');
  const [filePath, setFilePath] = useState('');
  const [folderPath, setFolderPath] = useState('');

  const [preview, setPreview] = useState<BrowserExtensionStorePreview | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const previewRequestRef = useRef(0);

  useEffect(() => {
    if (!isOpen) {
      setErrorMessage(null);
      setPreview(null);
      setIsLoadingPreview(false);
      setIsInstalling(false);
    }
  }, [isOpen]);

  const handleTabChange = useCallback((key: Key) => {
    setActiveTab(String(key) as InstallTabKey);
    setErrorMessage(null);
    setPreview(null);
  }, []);

  const fetchPreview = useCallback(
    async (input: string, source: 'chrome-web-store' | 'edge-addons', silent = false) => {
      const trimmed = input.trim();
      if (!trimmed) return;

      const reqId = ++previewRequestRef.current;
      setIsLoadingPreview(true);
      if (!silent) setErrorMessage(null);

      try {
        const result = await browserExtensionsIpc.previewStoreExtension(trimmed, source);
        if (previewRequestRef.current !== reqId) return;
        setPreview(result);
      } catch (err) {
        if (previewRequestRef.current !== reqId) return;
        setPreview(null);
        if (!silent) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : t('browserExtensions.install.previewFailed', 'Failed to fetch extension preview.'),
          );
        }
      } finally {
        if (previewRequestRef.current === reqId) {
          setIsLoadingPreview(false);
        }
      }
    },
    [t],
  );

  // Auto-preview Edge Add-ons when user pastes a full Edge URL or 32-char extension ID
  useEffect(() => {
    if (!isOpen || activeTab !== 'edge-addons') return;
    if (!looksLikeEdgeInput(edgeInput)) {
      setPreview(null);
      return;
    }

    const timer = setTimeout(() => {
      fetchPreview(edgeInput, 'edge-addons', true);
    }, 350);

    return () => clearTimeout(timer);
  }, [isOpen, activeTab, edgeInput, fetchPreview]);

  const handleBrowseStore = useCallback(
    (url: string) => {
      contextMenuIpc.send.rightClickItems.newTab(url);
      onOpenChange(false);
    },
    [onOpenChange],
  );

  const handlePickFile = useCallback(async () => {
    setErrorMessage(null);
    try {
      const picked = await browserExtensionsIpc.pickExtensionFile();
      if (picked) setFilePath(picked);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const handlePickFolder = useCallback(async () => {
    setErrorMessage(null);
    try {
      const picked = await browserExtensionsIpc.pickUnpackedFolder();
      if (picked) setFolderPath(picked);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const canInstall = useMemo(() => {
    if (isInstalling) return false;
    switch (activeTab) {
      case 'chrome-web-store':
        return chromeInput.trim().length > 0;
      case 'edge-addons':
        return edgeInput.trim().length > 0;
      case 'file':
        return filePath.trim().length > 0;
      case 'unpacked':
        return folderPath.trim().length > 0;
      default:
        return false;
    }
  }, [activeTab, chromeInput, edgeInput, filePath, folderPath, isInstalling]);

  const handleInstall = useCallback(async () => {
    if (!canInstall) return;

    setIsInstalling(true);
    setErrorMessage(null);

    try {
      let installed: BrowserExtensionInfo;
      if (activeTab === 'chrome-web-store') {
        installed = await browserExtensionsIpc.installFromStore(chromeInput.trim(), 'chrome-web-store');
      } else if (activeTab === 'edge-addons') {
        installed = await browserExtensionsIpc.installFromStore(edgeInput.trim(), 'edge-addons');
      } else if (activeTab === 'file') {
        installed = await browserExtensionsIpc.installFromFile(filePath.trim());
      } else {
        installed = await browserExtensionsIpc.installUnpacked(folderPath.trim());
      }

      topToast.success(
        t('browserExtensions.install.success', '{name} installed successfully!', {name: installed.name}),
      );
      setChromeInput('');
      setEdgeInput('');
      setFilePath('');
      setFolderPath('');
      setPreview(null);
      onInstalled?.(installed);
      onOpenChange(false);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : t('browserExtensions.install.failed', 'Failed to install browser extension.');
      setErrorMessage(message);
      topToast.danger(message);
    } finally {
      setIsInstalling(false);
    }
  }, [activeTab, canInstall, chromeInput, edgeInput, filePath, folderPath, onInstalled, onOpenChange, t]);

  const activeProgress =
    installProgress && installProgress.stage !== 'done' && installProgress.stage !== 'error' ? installProgress : null;

  return (
    <TabModal
      size="lg"
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      dialogClassName="max-w-3xl!"
      isDismissable={!isInstalling}>
      <Modal.CloseTrigger />
      <Modal.Header>
        <Modal.Heading className="flex items-center gap-x-2">
          <PuzzleIcon className="size-5 text-accent" />
          <span>{t('browserExtensions.install.title', 'Install Browser Extension')}</span>
        </Modal.Heading>
      </Modal.Header>

      <Modal.Body className="flex flex-col gap-y-4 py-2">
        <Tabs variant="secondary" selectedKey={activeTab} onSelectionChange={handleTabChange}>
          <Tabs.ListContainer>
            <Tabs.List aria-label={t('browserExtensions.install.sourcesAria', 'Extension installation sources')}>
              <Tabs.Tab id="chrome-web-store" className="w-auto shrink-0 whitespace-nowrap">
                <span className="flex items-center gap-x-1.5">
                  <SiChromewebstore className="size-3.5 shrink-0" />
                  <span>{t('browserExtensions.sources.chromeWebStore', 'Chrome Web Store')}</span>
                </span>
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="edge-addons" className="w-auto shrink-0 whitespace-nowrap">
                <span className="flex items-center gap-x-1.5">
                  <GlobalIcon className="size-4 shrink-0" />
                  <span>{t('browserExtensions.sources.edgeAddons', 'Edge Add-ons')}</span>
                </span>
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="file" className="w-auto shrink-0 whitespace-nowrap">
                <span className="flex items-center gap-x-1.5">
                  <ArchiveDownIcon className="size-4 shrink-0" />
                  <span>{t('browserExtensions.install.crxZipTab', 'CRX / ZIP')}</span>
                </span>
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="unpacked" className="w-auto shrink-0 whitespace-nowrap">
                <span className="flex items-center gap-x-1.5">
                  <FolderWithFilesIcon className="size-4 shrink-0" />
                  <span>{t('browserExtensions.sources.unpacked', 'Unpacked')}</span>
                </span>
                <Tabs.Indicator />
              </Tabs.Tab>
            </Tabs.List>
          </Tabs.ListContainer>

          {/* Chrome Web Store */}
          <Tabs.Panel id="chrome-web-store" className="flex flex-col gap-y-3 pt-4">
            <p className="text-xs text-muted">
              {t(
                'browserExtensions.install.chromeDesc',
                'Paste a Chrome Web Store extension URL or its 32-character extension ID to download ' +
                  'and install directly.',
              )}
            </p>
            <div className="flex items-end gap-x-2">
              <TextField className="flex-1" isDisabled={isInstalling} name="chrome-store-input">
                <Label className="text-xs font-semibold text-foreground">
                  {t('browserExtensions.install.storeUrlOrId', 'Store URL or Extension ID')}
                </Label>
                <Input
                  onKeyDown={e => {
                    if (e.key === 'Enter' && canInstall) handleInstall();
                  }}
                  placeholder={t(
                    'browserExtensions.install.chromePlaceholder',
                    'https://chromewebstore.google.com/detail/... or 32-char ID',
                  )}
                  value={chromeInput}
                  variant="secondary"
                  disabled={isInstalling}
                  className="font-JetBrainsMono text-xs"
                  onChange={e => setChromeInput(e.target.value)}
                />
              </TextField>
              <Button
                size="sm"
                variant="secondary"
                isPending={isLoadingPreview}
                onPress={() => fetchPreview(chromeInput, 'chrome-web-store')}
                isDisabled={isInstalling || !looksLikeChromeInput(chromeInput)}>
                <MagnifierIcon className="size-4" />
                {t('browserExtensions.install.preview', 'Preview')}
              </Button>
            </div>
            <div>
              <Button
                size="sm"
                variant="ghost"
                isDisabled={isInstalling}
                onPress={() => handleBrowseStore('https://chromewebstore.google.com')}>
                <SquareTopDownIcon className="size-4" />
                {t('browserExtensions.install.browseChromeStore', 'Browse Chrome Web Store')}
              </Button>
            </div>
          </Tabs.Panel>

          {/* Microsoft Edge Add-ons */}
          <Tabs.Panel id="edge-addons" className="flex flex-col gap-y-3 pt-4">
            <p className="text-xs text-muted">
              {t(
                'browserExtensions.install.edgeDesc',
                'Paste a Microsoft Edge Add-ons URL or 32-character ID. Store metadata is fetched ' +
                  'automatically for preview.',
              )}
            </p>
            <div className="flex items-end gap-x-2">
              <TextField className="flex-1" name="edge-store-input" isDisabled={isInstalling}>
                <Label className="text-xs font-semibold text-foreground">
                  {t('browserExtensions.install.storeUrlOrId', 'Store URL or Extension ID')}
                </Label>
                <Input
                  onKeyDown={e => {
                    if (e.key === 'Enter' && canInstall) handleInstall();
                  }}
                  placeholder={t(
                    'browserExtensions.install.edgePlaceholder',
                    'https://microsoftedge.microsoft.com/addons/detail/... or 32-char ID',
                  )}
                  value={edgeInput}
                  variant="secondary"
                  disabled={isInstalling}
                  className="font-JetBrainsMono text-xs"
                  onChange={e => setEdgeInput(e.target.value)}
                />
              </TextField>
              <Button
                size="sm"
                variant="secondary"
                isPending={isLoadingPreview}
                isDisabled={isInstalling || !edgeInput.trim()}
                onPress={() => fetchPreview(edgeInput, 'edge-addons')}>
                <MagnifierIcon className="size-4" />
                {t('browserExtensions.install.preview', 'Preview')}
              </Button>
            </div>
            <div>
              <Button
                size="sm"
                variant="ghost"
                isDisabled={isInstalling}
                onPress={() => handleBrowseStore('https://microsoftedge.microsoft.com/addons')}>
                <SquareTopDownIcon className="size-4" />
                {t('browserExtensions.install.browseEdgeStore', 'Browse Edge Add-ons')}
              </Button>
            </div>
          </Tabs.Panel>

          {/* CRX / ZIP File */}
          <Tabs.Panel id="file" className="flex flex-col gap-y-3 pt-4">
            <p className="text-xs text-muted">
              {t(
                'browserExtensions.install.fileDesc',
                'Install a local Chromium .crx package (CRX2 or CRX3) or a .zip archive containing manifest.json.',
              )}
            </p>
            <div className="flex items-center gap-x-2">
              <Button size="sm" variant="secondary" onPress={handlePickFile} isDisabled={isInstalling}>
                <ArchiveDownIcon className="size-4" />
                {t('browserExtensions.install.pickFile', 'Choose CRX / ZIP File')}
              </Button>
              {filePath && (
                <Button size="sm" variant="ghost" isDisabled={isInstalling} onPress={() => setFilePath('')} isIconOnly>
                  <CloseCircleIcon className="size-4" />
                </Button>
              )}
            </div>
            {filePath && (
              <Surface variant="secondary" className="rounded-2xl border border-border/70 px-3 py-2.5">
                <span className="block truncate font-JetBrainsMono text-xs text-foreground">{filePath}</span>
              </Surface>
            )}
          </Tabs.Panel>

          {/* Unpacked Folder */}
          <Tabs.Panel id="unpacked" className="flex flex-col gap-y-3 pt-4">
            <p className="text-xs text-muted">
              {t(
                'browserExtensions.install.unpackedDesc',
                'Load an unpacked extension folder directly from disk. The folder must contain a valid ' +
                  'manifest.json file.',
              )}
            </p>
            <div className="flex items-center gap-x-2">
              <Button size="sm" variant="secondary" isDisabled={isInstalling} onPress={handlePickFolder}>
                <FolderOpenIcon className="size-4" />
                {t('browserExtensions.install.pickFolder', 'Select Extension Folder')}
              </Button>
              {folderPath && (
                <Button
                  size="sm"
                  variant="ghost"
                  isDisabled={isInstalling}
                  onPress={() => setFolderPath('')}
                  isIconOnly>
                  <CloseCircleIcon className="size-4" />
                </Button>
              )}
            </div>
            {folderPath && (
              <Surface variant="secondary" className="rounded-2xl border border-border/70 px-3 py-2.5">
                <span className="block truncate font-JetBrainsMono text-xs text-foreground">{folderPath}</span>
              </Surface>
            )}
          </Tabs.Panel>
        </Tabs>

        {/* Store Preview Card */}
        {preview && (activeTab === 'chrome-web-store' || activeTab === 'edge-addons') && (
          <Card variant="secondary" className="border border-border/70">
            <Card.Content className="flex flex-row items-start gap-x-3 p-3.5">
              <div
                className={
                  'flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl ' +
                  'border border-border/60 bg-surface'
                }>
                {preview.logoUrl ? (
                  <img src={preview.logoUrl} alt={preview.name || preview.id} className="size-8 object-contain" />
                ) : (
                  <PuzzleIcon className="size-6 text-accent" />
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-sm font-semibold text-foreground">{preview.name || preview.id}</span>
                  {preview.version && (
                    <Chip size="sm" variant="soft">
                      v{preview.version}
                    </Chip>
                  )}
                  <Chip size="sm" variant="soft" color="accent">
                    {preview.source === 'edge-addons'
                      ? t('browserExtensions.sources.edgeAddons', 'Edge Add-ons')
                      : t('browserExtensions.sources.chromeWebStore', 'Chrome Web Store')}
                  </Chip>
                </div>
                {preview.developer && (
                  <span className="text-xs text-muted">
                    {t('browserExtensions.install.byDeveloper', 'By {developer}', {developer: preview.developer})}
                  </span>
                )}
                {preview.description && <p className="line-clamp-2 text-xs text-muted">{preview.description}</p>}
              </div>
            </Card.Content>
          </Card>
        )}

        {/* Live Install Progress */}
        {(isInstalling || activeProgress) && (
          <Surface variant="secondary" className="flex flex-col gap-y-2 rounded-2xl border border-accent/30 p-3">
            <div className="flex items-center justify-between gap-x-2">
              <div className="flex items-center gap-x-2 text-xs font-medium text-foreground">
                <Spinner size="sm" color="accent" />
                <span>
                  {activeProgress?.message || t('browserExtensions.install.installing', 'Installing extension...')}
                </span>
              </div>
              {typeof activeProgress?.progress === 'number' && (
                <span className="font-JetBrainsMono text-xs text-muted">{Math.round(activeProgress.progress)}%</span>
              )}
            </div>
            {typeof activeProgress?.progress === 'number' && (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-tertiary">
                <div
                  className="h-full rounded-full bg-accent transition-all duration-200"
                  style={{width: `${Math.max(4, Math.min(100, activeProgress.progress))}%`}}
                />
              </div>
            )}
          </Surface>
        )}

        {/* Inline Error */}
        {errorMessage && (
          <Surface
            variant="secondary"
            className="flex items-start gap-x-2 rounded-2xl border border-danger/40 bg-danger/10 p-3 text-danger">
            <DangerTriangleIcon className="mt-0.5 size-4 shrink-0" />
            <span className="text-xs break-words">{errorMessage}</span>
          </Surface>
        )}
      </Modal.Body>

      <Modal.Footer className="flex justify-end gap-x-2 pt-3">
        <Button size="sm" variant="ghost" isDisabled={isInstalling} onPress={() => onOpenChange(false)}>
          {t('common.cancel', 'Cancel')}
        </Button>
        <Button size="sm" variant="primary" onPress={handleInstall} isPending={isInstalling} isDisabled={!canInstall}>
          {!isInstalling && <CloudDownloadIcon className="size-4" />}
          {activeTab === 'unpacked'
            ? t('browserExtensions.actions.loadUnpacked', 'Load Unpacked')
            : t('browserExtensions.actions.install', 'Install')}
        </Button>
      </Modal.Footer>
    </TabModal>
  );
}
