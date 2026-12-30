import type {BrowserExtensionInfo} from '@lynx_common/types/browserExtensions';
import browserExtensionsIpc from '@lynx_shared/ipc/browserExtensions';
import contextMenuIpc from '@lynx_shared/ipc/contextMenu';
import {useTranslation} from '@lynx_shared/localization';
import {
  Code2Icon,
  ForbiddenCircleIcon,
  PinIcon,
  PuzzleIcon,
  SettingsIcon,
  TrashBin2Icon,
  Tuning2Icon,
} from '@solar-icons/react/bold-duotone';
import {memo, useCallback, useEffect, useState} from 'react';

import {useContextState} from '../../redux/reducer';
import Separator from '../right_click/Separator';
import {ActionButton, createActionHandler} from '../right_click/Utils';

/**
 * Right-click context menu for pinned browser extension toolbar icons.
 */
const ExtensionIconMenu = memo(function ExtensionIconMenu() {
  const {t} = useTranslation();
  const payload = useContextState('extensionIconMenu');

  const extensionId = payload?.extensionId;
  const anchor = payload?.anchor ?? {x: 0, y: 40, width: 32, height: 32};
  const sourceWindow = payload?.sourceWindow ?? 'main';

  const [extension, setExtension] = useState<BrowserExtensionInfo | null>(() => payload?.extension ?? null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setImgFailed(false);

    if (payload?.extension) {
      setExtension(payload.extension);
    } else if (extensionId) {
      browserExtensionsIpc
        .getOne(extensionId)
        .then(ext => {
          if (active) setExtension(ext);
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [extensionId, payload?.extension]);

  const handleHeaderClick = useCallback(() => {
    if (!extension) return;
    createActionHandler(() => {
      if (extension.storeUrl) {
        contextMenuIpc.send.rightClickItems.newTab(extension.storeUrl);
      } else {
        browserExtensionsIpc.openManagePage({action: 'details', extensionId: extension.id});
      }
    })();
  }, [extension]);

  const handleOpenOptions = useCallback(() => {
    if (!extension) return;
    createActionHandler(() => {
      browserExtensionsIpc.openOptionsPage(extension.id).catch(() => {});
    })();
  }, [extension]);

  const handleTogglePin = useCallback(() => {
    if (!extension) return;
    createActionHandler(() => {
      browserExtensionsIpc.setPinned(extension.id, !extension.pinned).catch(() => {});
    })();
  }, [extension]);

  const handleInspectPopup = useCallback(() => {
    if (!extension) return;
    createActionHandler(() => {
      browserExtensionsIpc.inspectPopup(extension.id, anchor, sourceWindow).catch(() => {});
    })();
  }, [extension, anchor, sourceWindow]);

  const handleManage = useCallback(() => {
    if (!extension) return;
    createActionHandler(() => {
      browserExtensionsIpc.openManagePage({action: 'details', extensionId: extension.id});
    })();
  }, [extension]);

  const handleDisable = useCallback(() => {
    if (!extension) return;
    createActionHandler(() => {
      browserExtensionsIpc.setEnabled(extension.id, false).catch(() => {});
    })();
  }, [extension]);

  const handleRemove = useCallback(() => {
    if (!extension) return;
    createActionHandler(() => {
      browserExtensionsIpc.uninstall(extension.id).catch(() => {});
    })();
  }, [extension]);

  if (!extension) return null;

  const hasPopup = Boolean(extension.hasPopup || payload?.actionState?.hasPopup);

  return (
    <div className="flex min-w-[220px] select-none flex-col gap-y-1 overflow-hidden px-1.5 py-2">
      <div
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleHeaderClick();
          }
        }}
        className={
          'flex w-full cursor-pointer items-center gap-x-2 rounded-xl px-3 py-2 ' +
          'transition-colors duration-100 hover:bg-surface-tertiary'
        }
        tabIndex={0}
        role="button"
        onClick={handleHeaderClick}>
        {extension.iconUrl && !imgFailed ? (
          <img
            alt={extension.name}
            src={extension.iconUrl}
            onError={() => setImgFailed(true)}
            className="size-4 shrink-0 rounded-xs object-contain"
          />
        ) : (
          <PuzzleIcon className="size-4 shrink-0 text-accent" />
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium text-foreground">{extension.name}</span>
          <span className="text-[10px] text-muted">v{extension.version}</span>
        </div>
      </div>

      <Separator />

      {extension.hasOptionsPage && (
        <ActionButton
          onPress={handleOpenOptions}
          icon={<SettingsIcon className="size-4 text-muted" />}
          title={t('browserExtensions.iconMenu.options', 'Options')}
        />
      )}

      <ActionButton
        title={
          extension.pinned
            ? t('browserExtensions.iconMenu.unpin', 'Unpin')
            : t('browserExtensions.iconMenu.pinToToolbar', 'Pin to toolbar')
        }
        onPress={handleTogglePin}
        icon={<PinIcon className={`size-4 ${extension.pinned ? 'text-warning' : 'text-accent'}`} />}
      />

      {hasPopup && (
        <ActionButton
          onPress={handleInspectPopup}
          icon={<Code2Icon className="size-4 text-muted" />}
          title={t('browserExtensions.iconMenu.inspectPopup', 'Inspect popup')}
        />
      )}

      <ActionButton
        onPress={handleManage}
        icon={<Tuning2Icon className="size-4 text-muted" />}
        title={t('browserExtensions.iconMenu.manageExtension', 'Manage extension')}
      />

      <Separator />

      <ActionButton
        onPress={handleDisable}
        title={t('browserExtensions.iconMenu.disable', 'Disable')}
        icon={<ForbiddenCircleIcon className="size-4 text-warning" />}
      />

      <ActionButton
        onPress={handleRemove}
        className="text-danger"
        icon={<TrashBin2Icon className="size-4 text-danger" />}
        title={t('browserExtensions.iconMenu.removeExtension', 'Remove extension')}
      />
    </div>
  );
});

export default ExtensionIconMenu;
