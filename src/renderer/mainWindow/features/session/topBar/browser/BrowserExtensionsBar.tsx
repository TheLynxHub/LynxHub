import {Button, Spinner} from '@heroui/react';
import LynxTooltip from '@lynx/components/LynxTooltip';
import {topToast} from '@lynx/layouts/ToastProviders';
import {useBrowserExtensionsState} from '@lynx/redux/reducers/browserExtensions';
import {RunningCard} from '@lynx/types';
import type {BrowserExtensionActionState, BrowserExtensionInfo} from '@lynx_common/types/browserExtensions';
import browserExtensionsIpc, {ExtensionAnchorRect} from '@lynx_shared/ipc/browserExtensions';
import {useTranslation} from '@lynx_shared/localization';
import {CheckCircleIcon, DownloadIcon, PuzzleIcon} from '@solar-icons/react/bold-duotone';
import {memo, MouseEvent, useCallback, useMemo, useRef, useState} from 'react';

const CWS_DETAIL_PATH_REGEX = /^\/detail\/(?:[^/]+\/)?([a-p]{32})(?:\/|$)/i;
const CWS_LEGACY_PATH_REGEX = /^\/webstore\/detail\/(?:[^/]+\/)?([a-p]{32})(?:\/|$)/i;
const EDGE_DETAIL_PATH_REGEX = /^\/addons\/detail\/(?:[^/]+\/)?([a-p]{32})(?:\/|$)/i;

type StoreMatch = {
  id: string;
  source: 'chrome-web-store' | 'edge-addons';
};

function detectStoreExtensionUrl(url: string): StoreMatch | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (host === 'chromewebstore.google.com') {
      const match = parsed.pathname.match(CWS_DETAIL_PATH_REGEX);
      if (match) return {id: match[1].toLowerCase(), source: 'chrome-web-store'};
    } else if (host === 'chrome.google.com') {
      const match = parsed.pathname.match(CWS_LEGACY_PATH_REGEX);
      if (match) return {id: match[1].toLowerCase(), source: 'chrome-web-store'};
    } else if (host === 'microsoftedge.microsoft.com') {
      const match = parsed.pathname.match(EDGE_DETAIL_PATH_REGEX);
      if (match) return {id: match[1].toLowerCase(), source: 'edge-addons'};
    }
  } catch {
    return null;
  }
  return null;
}

function toAnchorRect(el: HTMLElement | null): ExtensionAnchorRect {
  const rect = el?.getBoundingClientRect();
  if (!rect) return {x: 0, y: 40, width: 32, height: 32};
  return {
    x: Math.round(rect.x),
    y: Math.round(rect.y),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
  };
}

type PinnedActionButtonProps = {
  extension: BrowserExtensionInfo;
  actionState?: BrowserExtensionActionState;
  isPopupOpen: boolean;
};

const PinnedActionButton = memo(({extension, actionState, isPopupOpen}: PinnedActionButtonProps) => {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const iconUrl = actionState?.iconUrl || extension.iconUrl;
  const title = actionState?.title || extension.defaultTitle || extension.name;
  const badgeText = actionState?.badgeText || '';
  const isActionEnabled = actionState ? actionState.enabled : true;

  const handlePress = useCallback(() => {
    browserExtensionsIpc.triggerAction(extension.id, toAnchorRect(btnRef.current), 'main').catch(err => {
      console.warn('[BrowserExtensions] Failed to trigger action:', err);
    });
  }, [extension.id]);

  const handleContextMenu = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      browserExtensionsIpc.openExtensionIconMenu(extension.id, toAnchorRect(btnRef.current), 'main');
    },
    [extension.id],
  );

  return (
    <LynxTooltip delay={600} content={title}>
      <Button
        className={
          'relative shrink-0 transition-opacity ' +
          (isPopupOpen ? 'bg-surface-tertiary ring-1 ring-accent/50 ' : '') +
          (!isActionEnabled ? 'opacity-45' : '')
        }
        size="sm"
        ref={btnRef}
        aria-label={title}
        onPress={handlePress}
        onContextMenu={handleContextMenu}
        variant={isPopupOpen ? 'secondary' : 'ghost'}
        isIconOnly>
        {iconUrl && !imgFailed ? (
          <img
            alt={title}
            src={iconUrl}
            onError={() => setImgFailed(true)}
            className="size-4 rounded-xs object-contain"
          />
        ) : (
          <PuzzleIcon className="size-4" />
        )}
        {badgeText && (
          <span
            style={{
              backgroundColor: actionState?.badgeBackgroundColor || '#4f46e5',
              color: actionState?.badgeTextColor || '#ffffff',
            }}
            className={
              'pointer-events-none absolute -bottom-0.5 end-0 min-w-[14px] max-w-[26px] ' +
              'truncate rounded-sm px-0.5 text-center text-[9px] font-bold leading-tight shadow-xs'
            }>
            {badgeText}
          </span>
        )}
      </Button>
    </LynxTooltip>
  );
});

PinnedActionButton.displayName = 'PinnedActionButton';

type Props = {
  runningCard: RunningCard;
};

/**
 * Toolbar strip displaying a one-click Chrome/Edge store install pill,
 * pinned browser extension action buttons, and the Extensions (Puzzle) menu button.
 */
const BrowserExtensionsBar = memo(({runningCard}: Props) => {
  const {t} = useTranslation();
  const extensions = useBrowserExtensionsState('extensions');
  const actionStates = useBrowserExtensionsState('actionStates');
  const settings = useBrowserExtensionsState('settings');
  const openPopupExtensionId = useBrowserExtensionsState('openPopupExtensionId');
  const installProgress = useBrowserExtensionsState('installProgress');

  const puzzleBtnRef = useRef<HTMLButtonElement | null>(null);
  const [installingId, setInstallingId] = useState<string | null>(null);

  const effectiveUrl = runningCard.currentAddress || runningCard.customAddress || '';
  const storeMatch = useMemo(() => detectStoreExtensionUrl(effectiveUrl), [effectiveUrl]);

  const isStoreExtensionInstalled = useMemo(() => {
    if (!storeMatch) return false;
    return extensions.some(
      ext => ext.id.toLowerCase() === storeMatch.id || ext.storeId?.toLowerCase() === storeMatch.id,
    );
  }, [extensions, storeMatch]);

  const isStoreInstalling = useMemo(() => {
    if (!storeMatch) return false;
    if (installingId === storeMatch.id) return true;
    return (
      installProgress?.extensionId?.toLowerCase() === storeMatch.id &&
      installProgress.stage !== 'done' &&
      installProgress.stage !== 'error'
    );
  }, [storeMatch, installingId, installProgress]);

  const pinnedExtensions = useMemo(
    () =>
      extensions
        .filter(ext => ext.enabled && ext.pinned)
        .sort((a, b) => a.toolbarOrder - b.toolbarOrder || a.installedAt - b.installedAt),
    [extensions],
  );

  const enabledCount = useMemo(() => extensions.filter(ext => ext.enabled).length, [extensions]);

  const handleInstallFromStore = useCallback(async () => {
    if (!storeMatch || !effectiveUrl || isStoreInstalling || isStoreExtensionInstalled) return;
    setInstallingId(storeMatch.id);
    try {
      const installed = await browserExtensionsIpc.installFromStore(effectiveUrl, storeMatch.source);
      topToast.success(
        t('browserExtensions.toolbar.installSuccess', '{name} added to LynxHub', {
          name: installed.name || storeMatch.id,
        }),
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      topToast.danger(
        t('browserExtensions.toolbar.installFailed', 'Failed to install extension: {error}', {
          error: message,
        }),
      );
    } finally {
      setInstallingId(prev => (prev === storeMatch.id ? null : prev));
    }
  }, [storeMatch, effectiveUrl, isStoreInstalling, isStoreExtensionInstalled, t]);

  const handleOpenExtensionsMenu = useCallback(() => {
    browserExtensionsIpc.openExtensionsMenu(toAnchorRect(puzzleBtnRef.current), 'main');
  }, []);

  if (!settings.enabled) return null;

  return (
    <div className="flex shrink-0 items-center gap-x-0.5">
      {storeMatch && (
        <Button
          size="sm"
          onPress={handleInstallFromStore}
          isDisabled={isStoreExtensionInstalled || isStoreInstalling}
          variant={isStoreExtensionInstalled ? 'secondary' : 'primary'}
          className="me-1 h-7 shrink-0 gap-x-1 rounded-full px-2.5 text-xs font-medium">
          {isStoreInstalling ? (
            <>
              <Spinner size="sm" color="current" />
              <span>{t('browserExtensions.toolbar.installing', 'Installing...')}</span>
            </>
          ) : isStoreExtensionInstalled ? (
            <>
              <CheckCircleIcon className="size-3.5 text-success" />
              <span>{t('browserExtensions.toolbar.installed', 'Installed')}</span>
            </>
          ) : (
            <>
              <DownloadIcon className="size-3.5" />
              <span>{t('browserExtensions.toolbar.addToLynxHub', 'Add to LynxHub')}</span>
            </>
          )}
        </Button>
      )}

      {pinnedExtensions.map(ext => (
        <PinnedActionButton
          key={ext.id}
          extension={ext}
          actionState={actionStates[ext.id]}
          isPopupOpen={openPopupExtensionId === ext.id}
        />
      ))}

      <LynxTooltip delay={700} content={t('browserExtensions.toolbar.extensions', 'Extensions')}>
        <Button
          size="sm"
          variant="ghost"
          ref={puzzleBtnRef}
          className="relative shrink-0"
          onPress={handleOpenExtensionsMenu}
          aria-label={t('browserExtensions.toolbar.extensions', 'Extensions')}
          isIconOnly>
          <PuzzleIcon className="size-4" />
          {(enabledCount > 0 || openPopupExtensionId) && (
            <span
              className={
                'pointer-events-none absolute -bottom-0.5 end-0 min-w-[14px] rounded-full px-1 ' +
                'text-center text-[9px] font-bold leading-tight ' +
                (openPopupExtensionId ? 'bg-accent text-accent-foreground' : 'bg-surface-tertiary text-foreground/80')
              }>
              {enabledCount}
            </span>
          )}
        </Button>
      </LynxTooltip>
    </div>
  );
});

BrowserExtensionsBar.displayName = 'BrowserExtensionsBar';

export default BrowserExtensionsBar;
