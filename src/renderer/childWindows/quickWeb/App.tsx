import {Button, Input, Spinner} from '@heroui/react';
import type {
  BrowserExtensionActionState,
  BrowserExtensionInfo,
  BrowserExtensionsSettings,
} from '@lynx_common/types/browserExtensions';
import type {QuickWebNavState} from '@lynx_common/types/ipc';
import type {QuickWebStorage} from '@lynx_common/types/storage';
import browserExtensionsIpc, {ExtensionAnchorRect} from '@lynx_shared/ipc/browserExtensions';
import contextMenuIpc from '@lynx_shared/ipc/contextMenu';
import quickWebIpc from '@lynx_shared/ipc/quickWeb';
import {useTranslation} from '@lynx_shared/localization';
import {
  Code2Icon,
  EarthIcon,
  PinIcon,
  PuzzleIcon,
  RefreshIcon,
  SquareTopDownIcon,
} from '@solar-icons/react/bold-duotone';
import {AltArrowDownIcon, ArrowLeftIcon, ArrowRightIcon} from '@solar-icons/react/line-duotone';
import {Minus, X} from 'lucide-react';
import {KeyboardEvent, MouseEvent, useEffect, useMemo, useRef, useState} from 'react';

const DEFAULT_CONFIG: QuickWebStorage = {
  enabled: false,
  items: [],
  activeItemId: undefined,
  globalHotkey: {
    name: 'quickWeb',
    key: 'w',
    alt: true,
    control: false,
    shift: false,
    meta: false,
  },
  globalHotkeyEnabled: true,
  keepAliveOnClose: true,
  hideOnBlur: false,
  alwaysOnTop: false,
  sessionType: 'default',
};

export default function QuickWebApp() {
  const {t} = useTranslation();
  const [navState, setNavState] = useState<QuickWebNavState>({
    url: '',
    title: 'Quick Web',
    favIcon: '',
    isLoading: false,
    canGo: {back: false, forward: false},
    activeItemId: undefined,
    isPinned: false,
  });

  const [inputUrl, setInputUrl] = useState('');
  const [config, setConfig] = useState<QuickWebStorage>(DEFAULT_CONFIG);
  const [extensions, setExtensions] = useState<BrowserExtensionInfo[]>([]);
  const [actionStates, setActionStates] = useState<Record<string, BrowserExtensionActionState>>({});
  const [extSettings, setExtSettings] = useState<BrowserExtensionsSettings>({
    enabled: true,
    autoUpdate: true,
    enableInQuickWeb: true,
    developerMode: false,
  });
  const [openPopupExtId, setOpenPopupExtId] = useState<string | null>(null);
  const [failedIcons, setFailedIcons] = useState<Record<string, boolean>>({});
  const puzzleBtnRef = useRef<HTMLButtonElement | null>(null);

  const toAnchor = (el: HTMLElement | null): ExtensionAnchorRect => {
    const rect = el?.getBoundingClientRect();
    if (!rect) return {x: 0, y: 44, width: 32, height: 32};
    return {
      x: Math.round(rect.x),
      y: Math.round(rect.y),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    };
  };

  useEffect(() => {
    quickWebIpc.invoke.getConfig().then(cfg => {
      if (cfg) setConfig(cfg);
    });

    const offState = quickWebIpc.on.onStateChange(state => {
      setNavState(prev => ({...prev, ...state}));
      if (state.url) {
        setInputUrl(state.url);
      }
    });

    const offCanGo = quickWebIpc.on.onCanGo(canGo => {
      setNavState(prev => ({...prev, canGo}));
    });

    const offLoading = quickWebIpc.on.onLoading(isLoading => {
      setNavState(prev => ({...prev, isLoading}));
    });

    const offTitle = quickWebIpc.on.onTitleChange(title => {
      setNavState(prev => ({...prev, title}));
    });

    const offFavIcon = quickWebIpc.on.onFavIconChange(favIcon => {
      setNavState(prev => ({...prev, favIcon}));
    });

    const offUrl = quickWebIpc.on.onUrlChange(url => {
      setNavState(prev => ({...prev, url}));
      setInputUrl(url);
    });

    const offConfig = quickWebIpc.on.onConfigChange(cfg => {
      setConfig(cfg);
    });

    const offPinned = quickWebIpc.on.onPinnedChange(isPinned => {
      setNavState(prev => ({...prev, isPinned}));
    });

    const applyActionStates = (states: BrowserExtensionActionState[]) => {
      const next: Record<string, BrowserExtensionActionState> = {};
      for (const item of states) {
        next[item.extensionId] = item;
      }
      setActionStates(next);
    };

    Promise.all([
      browserExtensionsIpc.getAll(),
      browserExtensionsIpc.getSettings(),
      browserExtensionsIpc.getActionStates(),
    ])
      .then(([list, settings, states]) => {
        setExtensions(list);
        setExtSettings(settings);
        applyActionStates(states);
      })
      .catch(() => {
        // Ignore if browser extension manager is not yet ready
      });

    const offExtList = browserExtensionsIpc.onListChanged(list => setExtensions(list));
    const offExtActions = browserExtensionsIpc.onActionStatesChanged(states => applyActionStates(states));
    const offExtSettings = browserExtensionsIpc.onSettingsChanged(settings => setExtSettings(settings));
    const offExtPopup = browserExtensionsIpc.onPopupStateChanged(extId => setOpenPopupExtId(extId));

    return () => {
      offState();
      offCanGo();
      offLoading();
      offTitle();
      offFavIcon();
      offUrl();
      offConfig();
      offPinned();
      offExtList();
      offExtActions();
      offExtSettings();
      offExtPopup();
    };
  }, []);

  const showExtensions = extSettings.enabled && extSettings.enableInQuickWeb;
  const pinnedExtensions = useMemo(
    () =>
      extensions
        .filter(ext => ext.enabled && ext.pinned && ext.allowInQuickWeb)
        .sort((a, b) => a.toolbarOrder - b.toolbarOrder || a.installedAt - b.installedAt),
    [extensions],
  );
  const enabledExtCount = useMemo(
    () => extensions.filter(ext => ext.enabled && ext.allowInQuickWeb).length,
    [extensions],
  );

  const handleNavigate = () => {
    if (!inputUrl.trim()) return;
    quickWebIpc.send.loadUrl(inputUrl.trim());
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleNavigate();
    }
  };

  const handleOpenSwitcher = () => {
    contextMenuIpc.send.openQuickWebSwitcher({
      items: config.items,
      activeItemId: navState.activeItemId,
    });
  };

  const activeItem = config.items.find(i => i.id === navState.activeItemId);

  return (
    <div
      className={
        'size-full flex flex-col overflow-hidden bg-surface dark:bg-LynxRaisinBlack ' +
        'select-none font-sans text-foreground'
      }>
      {/* Draggable Custom Top Bar */}
      <header
        className={
          'h-11 w-full border-b border-surface-tertiary px-2 flex items-center ' +
          'justify-between gap-x-2 bg-surface/90 backdrop-blur-md shrink-0'
        }
        style={{WebkitAppRegion: 'drag'} as any}>
        {/* Left: Navigation Buttons */}
        <div style={{WebkitAppRegion: 'no-drag'} as any} className="flex items-center gap-x-1 shrink-0">
          <Button
            size="sm"
            variant="ghost"
            isDisabled={!navState.canGo.back}
            aria-label={t('common.back', 'Back')}
            onPress={() => quickWebIpc.send.goBack()}
            isIconOnly>
            <ArrowLeftIcon className="size-4" />
          </Button>

          <Button
            size="sm"
            variant="ghost"
            isDisabled={!navState.canGo.forward}
            aria-label={t('common.forward', 'Forward')}
            onPress={() => quickWebIpc.send.goForward()}
            isIconOnly>
            <ArrowRightIcon className="size-4" />
          </Button>

          <Button
            size="sm"
            variant="ghost"
            onPress={() => (navState.isLoading ? quickWebIpc.send.stop() : quickWebIpc.send.reload())}
            aria-label={navState.isLoading ? t('topBar.browserAction.stop', 'Stop') : t('common.reload', 'Reload')}
            isIconOnly>
            {navState.isLoading ? <Spinner size="sm" color="current" /> : <RefreshIcon className="size-4" />}
          </Button>
        </div>

        {/* Center: Quick Switcher & URL Bar */}
        <div
          style={{WebkitAppRegion: 'no-drag'} as any}
          className="flex-1 max-w-xl flex items-center gap-x-1.5 min-w-0">
          {/* Quick Switcher Button (triggers always-on-top contextMenu overlay) */}
          <Button
            size="sm"
            variant="secondary"
            onPress={handleOpenSwitcher}
            className="gap-x-1 max-w-36 sm:max-w-48 truncate shrink-0"
            aria-label={t('quickWeb.switcher', 'Quick Websites Switcher')}>
            {activeItem?.favIcon || navState.favIcon ? (
              <img
                onError={e => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
                alt=""
                src={activeItem?.favIcon || navState.favIcon}
                className="size-3.5 rounded-xs shrink-0 object-contain"
              />
            ) : (
              <EarthIcon className="size-3.5 shrink-0 text-accent-foreground" />
            )}
            <span className="truncate text-xs font-medium">
              {activeItem?.title || navState.title || t('quickWeb.defaultSitesTitle', 'Sites')}
            </span>
            <AltArrowDownIcon className="size-3 shrink-0 text-muted" />
          </Button>

          {/* URL Input Bar */}
          <div className="flex-1 min-w-0">
            <Input
              value={inputUrl}
              className="w-full"
              variant="secondary"
              onKeyDown={handleKeyDown}
              onChange={e => setInputUrl(e.target.value)}
              placeholder={t('quickWeb.searchPlaceholder', 'Search or enter web address...')}
            />
          </div>
        </div>

        {/* Right: Window & Tool Actions */}
        <div style={{WebkitAppRegion: 'no-drag'} as any} className="flex items-center gap-x-1 shrink-0">
          {showExtensions && (
            <>
              {pinnedExtensions.map(ext => {
                const actionState = actionStates[ext.id];
                const iconUrl = actionState?.iconUrl || ext.iconUrl;
                const title = actionState?.title || ext.defaultTitle || ext.name;
                const badgeText = actionState?.badgeText || '';
                const isPopupOpen = openPopupExtId === ext.id;
                const isDisabled = actionState ? !actionState.enabled : false;

                return (
                  <Button
                    onPress={e => {
                      const target = e.target as HTMLElement | null;
                      browserExtensionsIpc.triggerAction(ext.id, toAnchor(target), 'quickweb').catch(() => {});
                    }}
                    className={
                      'relative shrink-0 ' +
                      (isPopupOpen ? 'bg-surface-tertiary ring-1 ring-accent/50 ' : '') +
                      (isDisabled ? 'opacity-45' : '')
                    }
                    onContextMenu={(e: MouseEvent<HTMLButtonElement>) => {
                      e.preventDefault();
                      e.stopPropagation();
                      browserExtensionsIpc.openExtensionIconMenu(ext.id, toAnchor(e.currentTarget), 'quickweb');
                    }}
                    size="sm"
                    key={ext.id}
                    aria-label={title}
                    variant={isPopupOpen ? 'secondary' : 'ghost'}
                    isIconOnly>
                    {iconUrl && !failedIcons[ext.id] ? (
                      <img
                        alt={title}
                        src={iconUrl}
                        className="size-3.5 rounded-xs object-contain"
                        onError={() => setFailedIcons(prev => ({...prev, [ext.id]: true}))}
                      />
                    ) : (
                      <PuzzleIcon className="size-3.5" />
                    )}
                    {badgeText && (
                      <span
                        style={{
                          backgroundColor: actionState?.badgeBackgroundColor || '#4f46e5',
                          color: actionState?.badgeTextColor || '#ffffff',
                        }}
                        className={
                          'pointer-events-none absolute -bottom-0.5 end-0 min-w-[13px] max-w-[24px] ' +
                          'truncate rounded-sm px-0.5 text-center text-[8px] font-bold leading-tight'
                        }>
                        {badgeText}
                      </span>
                    )}
                  </Button>
                );
              })}

              <Button
                size="sm"
                variant="ghost"
                ref={puzzleBtnRef}
                className="relative shrink-0"
                aria-label={t('browserExtensions.toolbar.extensions', 'Extensions')}
                onPress={() => browserExtensionsIpc.openExtensionsMenu(toAnchor(puzzleBtnRef.current), 'quickweb')}
                isIconOnly>
                <PuzzleIcon className="size-4" />
                {enabledExtCount > 0 && (
                  <span
                    className={
                      'pointer-events-none absolute -bottom-0.5 end-0 min-w-[13px] rounded-full ' +
                      'bg-surface-tertiary px-1 text-center text-[8px] font-bold leading-tight text-foreground/80'
                    }>
                    {enabledExtCount}
                  </span>
                )}
              </Button>

              <div className="h-4 w-px bg-surface-tertiary mx-0.5" />
            </>
          )}

          <Button
            size="sm"
            variant="ghost"
            onPress={() => quickWebIpc.send.openInMainTab()}
            aria-label={t('quickWeb.openInMainTab', 'Open in LynxHub tab')}
            isIconOnly>
            <EarthIcon className="size-4 text-accent-foreground" />
          </Button>

          <Button
            size="sm"
            variant="ghost"
            onPress={() => quickWebIpc.send.openExternal()}
            aria-label={t('quickWeb.openExternal', 'Open in external browser')}
            isIconOnly>
            <SquareTopDownIcon className="size-4" />
          </Button>

          <Button
            size="sm"
            variant="ghost"
            onPress={() => quickWebIpc.send.toggleDevTools()}
            aria-label={t('quickWeb.toggleDevTools', 'Toggle DevTools')}
            isIconOnly>
            <Code2Icon className="size-4" />
          </Button>

          <Button
            aria-label={
              navState.isPinned ? t('quickWeb.unpinWindow', 'Unpin window') : t('quickWeb.pinWindow', 'Always on top')
            }
            size="sm"
            variant={navState.isPinned ? 'secondary' : 'ghost'}
            onPress={() => quickWebIpc.send.setAlwaysOnTop(!navState.isPinned)}
            isIconOnly>
            <PinIcon className={`size-4 ${navState.isPinned ? 'text-warning' : ''}`} />
          </Button>

          <div className="h-4 w-px bg-surface-tertiary mx-0.5" />

          <Button
            size="sm"
            variant="ghost"
            aria-label={t('quickWeb.minimize', 'Minimize')}
            onPress={() => quickWebIpc.send.minimizeWindow()}
            isIconOnly>
            <Minus className="size-4" />
          </Button>

          <Button
            size="sm"
            variant="ghost"
            className="hover:bg-danger-soft-hover"
            aria-label={t('common.close', 'Close')}
            onPress={() => quickWebIpc.send.closeWindow()}
            isIconOnly>
            <X className="size-4 text-danger" />
          </Button>
        </div>
      </header>

      {/* The WebContentsView is rendered natively by Electron underneath this header at y=44 */}
    </div>
  );
}
