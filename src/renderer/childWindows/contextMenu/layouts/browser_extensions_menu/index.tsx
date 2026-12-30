import {Button, Chip, ScrollShadow} from '@heroui/react';
import type {BrowserExtensionActionState, BrowserExtensionInfo} from '@lynx_common/types/browserExtensions';
import browserExtensionsIpc from '@lynx_shared/ipc/browserExtensions';
import contextMenuIpc from '@lynx_shared/ipc/contextMenu';
import {useTranslation} from '@lynx_shared/localization';
import {
  AddCircleIcon,
  MenuDotsVerticalIcon,
  PinIcon,
  PuzzleIcon,
  SettingsIcon,
  Tuning2Icon,
} from '@solar-icons/react/bold-duotone';
import {memo, useCallback, useEffect, useMemo, useState} from 'react';

import {useContextState} from '../../redux/reducer';
import Separator from '../right_click/Separator';
import {ActionButton, createActionHandler} from '../right_click/Utils';

function toActionMap(list?: BrowserExtensionActionState[]): Record<string, BrowserExtensionActionState> {
  const next: Record<string, BrowserExtensionActionState> = {};
  if (!list) return next;
  for (const item of list) {
    next[item.extensionId] = item;
  }
  return next;
}

/**
 * Puzzles popover listing all enabled browser extensions with quick pin/options/details controls
 * and footer links to install or manage extensions.
 */
const BrowserExtensionsMenu = memo(function BrowserExtensionsMenu() {
  const {t} = useTranslation();
  const payload = useContextState('browserExtensionsMenu');

  const sourceWindow = payload?.sourceWindow ?? 'main';
  const anchor = payload?.anchor ?? {x: 0, y: 40, width: 32, height: 32};

  const [extensions, setExtensions] = useState<BrowserExtensionInfo[]>(() => payload?.extensions ?? []);
  const [actionStates, setActionStates] = useState<Record<string, BrowserExtensionActionState>>(() =>
    toActionMap(payload?.actionStates),
  );
  const [failedIcons, setFailedIcons] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;

    if (payload?.extensions) {
      setExtensions(payload.extensions);
    } else {
      browserExtensionsIpc
        .getAll()
        .then(list => {
          if (active) setExtensions(list);
        })
        .catch(() => {});
    }

    if (payload?.actionStates) {
      setActionStates(toActionMap(payload.actionStates));
    } else {
      browserExtensionsIpc
        .getActionStates()
        .then(states => {
          if (active) setActionStates(toActionMap(states));
        })
        .catch(() => {});
    }

    const offList = browserExtensionsIpc.onListChanged(list => {
      if (active) setExtensions(list);
    });
    const offActions = browserExtensionsIpc.onActionStatesChanged(states => {
      if (active) setActionStates(toActionMap(states));
    });

    return () => {
      active = false;
      offList();
      offActions();
    };
  }, [payload]);

  const enabledExtensions = useMemo(
    () =>
      extensions
        .filter(ext => ext.enabled && (sourceWindow !== 'quickweb' || ext.allowInQuickWeb))
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.toolbarOrder - b.toolbarOrder),
    [extensions, sourceWindow],
  );

  const handleTrigger = useCallback(
    (extensionId: string) => {
      contextMenuIpc.send.hideWindow();
      browserExtensionsIpc.triggerAction(extensionId, anchor, sourceWindow).catch(() => {});
    },
    [anchor, sourceWindow],
  );

  const handleTogglePin = useCallback((ext: BrowserExtensionInfo) => {
    browserExtensionsIpc.setPinned(ext.id, !ext.pinned).catch(() => {});
  }, []);

  const handleOpenOptions = useCallback((extensionId: string) => {
    createActionHandler(() => {
      browserExtensionsIpc.openOptionsPage(extensionId).catch(() => {});
    })();
  }, []);

  const handleOpenDetails = useCallback((extensionId: string) => {
    createActionHandler(() => {
      browserExtensionsIpc.openManagePage({action: 'details', extensionId});
    })();
  }, []);

  const handleInstall = useCallback(
    () =>
      createActionHandler(() => {
        browserExtensionsIpc.openManagePage({action: 'install'});
      })(),
    [],
  );

  const handleManage = useCallback(
    () =>
      createActionHandler(() => {
        browserExtensionsIpc.openManagePage({action: 'manage'});
      })(),
    [],
  );

  return (
    <div className="flex w-80 select-none flex-col gap-y-1 p-1.5 font-sans text-foreground">
      <div className="flex items-center justify-between border-b border-border px-2 py-1.5">
        <div className="flex items-center gap-x-1.5">
          <PuzzleIcon className="size-4 text-accent" />
          <span className="text-xs font-semibold">{t('browserExtensions.menu.title', 'Extensions')}</span>
        </div>
        <Chip size="sm" variant="secondary" className="h-5 px-1.5 text-[10px]">
          {t('browserExtensions.menu.enabledCount', '{count} enabled', {count: enabledExtensions.length})}
        </Chip>
      </div>

      <ScrollShadow className="flex max-h-72 flex-col gap-y-0.5 p-0.5">
        {enabledExtensions.length === 0 ? (
          <div className="px-3 py-5 text-center text-xs text-muted">
            {t('browserExtensions.menu.empty', 'No browser extensions enabled yet.')}
          </div>
        ) : (
          enabledExtensions.map(ext => {
            const actionState = actionStates[ext.id];
            const iconUrl = actionState?.iconUrl || ext.iconUrl;
            const title = actionState?.title || ext.name;
            const badgeText = actionState?.badgeText;

            return (
              <div
                className={
                  'flex items-center justify-between gap-x-1 rounded-xl px-2 py-1.5 ' +
                  'transition-colors duration-100 hover:bg-surface-secondary'
                }
                key={ext.id}>
                <div
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleTrigger(ext.id);
                    }
                  }}
                  tabIndex={0}
                  role="button"
                  onClick={() => handleTrigger(ext.id)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-x-2.5">
                  {iconUrl && !failedIcons[ext.id] ? (
                    <img
                      alt={title}
                      src={iconUrl}
                      className="size-5 shrink-0 rounded-xs object-contain"
                      onError={() => setFailedIcons(prev => ({...prev, [ext.id]: true}))}
                    />
                  ) : (
                    <PuzzleIcon className="size-5 shrink-0 text-accent" />
                  )}

                  <div className="flex min-w-0 flex-1 items-center gap-x-1.5">
                    <span className="truncate text-xs font-medium text-foreground">{ext.name}</span>
                    {badgeText && (
                      <span
                        style={{
                          backgroundColor: actionState?.badgeBackgroundColor || '#4f46e5',
                          color: actionState?.badgeTextColor || '#ffffff',
                        }}
                        className="shrink-0 rounded-sm px-1 text-[10px] font-bold leading-tight">
                        {badgeText}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-x-0.5">
                  <Button
                    aria-label={
                      ext.pinned
                        ? t('browserExtensions.menu.unpin', 'Unpin from toolbar')
                        : t('browserExtensions.menu.pin', 'Pin to toolbar')
                    }
                    size="sm"
                    variant="ghost"
                    onPress={() => handleTogglePin(ext)}
                    isIconOnly>
                    <PinIcon className={`size-3.5 ${ext.pinned ? 'text-accent' : 'text-muted'}`} />
                  </Button>

                  {ext.hasOptionsPage && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onPress={() => handleOpenOptions(ext.id)}
                      aria-label={t('browserExtensions.menu.options', 'Options')}
                      isIconOnly>
                      <SettingsIcon className="size-3.5 text-muted" />
                    </Button>
                  )}

                  <Button
                    size="sm"
                    variant="ghost"
                    onPress={() => handleOpenDetails(ext.id)}
                    aria-label={t('browserExtensions.menu.details', 'Extension details')}
                    isIconOnly>
                    <MenuDotsVerticalIcon className="size-3.5 text-muted" />
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </ScrollShadow>

      <Separator />

      <div className="flex flex-col gap-y-0.5">
        <ActionButton
          onPress={handleInstall}
          icon={<AddCircleIcon className="size-4 text-accent" />}
          title={t('browserExtensions.menu.installExtension', 'Install Extension')}
        />
        <ActionButton
          onPress={handleManage}
          icon={<Tuning2Icon className="size-4 text-muted" />}
          title={t('browserExtensions.menu.manageExtensions', 'Manage Extensions')}
        />
      </div>
    </div>
  );
});

export default BrowserExtensionsMenu;
