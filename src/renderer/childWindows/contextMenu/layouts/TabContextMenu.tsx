import {Checkbox} from '@heroui/react';
import contextMenuIpc from '@lynx_shared/ipc/contextMenu';
import {useTranslation} from '@lynx_shared/localization';
import {BroomIcon, HistoryIcon, PinIcon} from '@solar-icons/react/bold-duotone';
import {DoubleAltArrowRightIcon} from '@solar-icons/react/linear';
import {X} from 'lucide-react';
import {memo, useCallback} from 'react';

import {useContextState} from '../redux/reducer';
import Separator from './right_click/Separator';
import {ActionButton, createActionHandler} from './right_click/Utils';

/**
 * Layout for Tab Item Context Menu.
 * Supports context actions for tabs: Pin/Unpin, Show Icon Only, Close, Force Close, Close Others, Close to Right, and Reopen Closed Tab.
 */
const TabContextMenu = memo(function TabContextMenu() {
  const {t} = useTranslation();
  const payload = useContextState('tabContextMenu');

  const tabId = payload?.tabId;
  const isPinned = Boolean(payload?.isPinned);
  const isIconOnly = Boolean(payload?.showIconOnly);
  const canCloseOthers = Boolean(payload?.canCloseOthers);
  const canCloseRight = Boolean(payload?.canCloseRight);
  const canReopenClosedTab = Boolean(payload?.canReopenClosedTab);

  const handleTogglePin = createActionHandler(() => {
    if (tabId) {
      contextMenuIpc.send.tabActionPin(tabId);
    }
  });

  const handleToggleShowIconOnly = useCallback(() => {
    contextMenuIpc.send.hideWindow();
    if (tabId) {
      contextMenuIpc.send.tabActionIconOnly(tabId);
    }
  }, [tabId]);

  const handleClose = createActionHandler(() => {
    if (tabId) {
      contextMenuIpc.send.tabActionClose(tabId);
    }
  });

  const handleForceClose = createActionHandler(() => {
    if (tabId) {
      contextMenuIpc.send.tabActionForceClose(tabId);
    }
  });

  const handleCloseOthers = createActionHandler(() => {
    if (tabId) {
      contextMenuIpc.send.tabActionCloseOthers(tabId);
    }
  });

  const handleCloseRight = createActionHandler(() => {
    if (tabId) {
      contextMenuIpc.send.tabActionCloseRight(tabId);
    }
  });

  const handleReopenClosed = createActionHandler(() => {
    contextMenuIpc.send.tabActionReopenClosed();
  });

  return (
    <div className="overflow-hidden px-1.5 flex flex-col gap-y-1 py-2 min-w-[220px]">
      <ActionButton
        onPress={handleTogglePin}
        icon={<PinIcon className={`size-4 ${isPinned ? 'text-warning' : 'text-accent'}`} />}
        title={isPinned ? t('contextMenu.unpinTab', 'Unpin Tab') : t('contextMenu.pinTab', 'Pin Tab')}
      />

      <Checkbox className="w-full" variant="secondary" isSelected={isIconOnly} onChange={handleToggleShowIconOnly}>
        <Checkbox.Content
          className={
            'w-full flex items-center gap-x-2 text-sm text-foreground select-none ' +
            'py-2.5 px-3 rounded-xl cursor-pointer hover:bg-surface-tertiary transition-colors duration-100'
          }>
          <Checkbox.Control>
            <Checkbox.Indicator />
          </Checkbox.Control>
          <span className="pointer-events-none text-nowrap">{t('contextMenu.showIconOnly', 'Show Icon Only')}</span>
        </Checkbox.Content>
      </Checkbox>

      <Separator />

      <ActionButton
        onPress={handleReopenClosed}
        isDisabled={!canReopenClosedTab}
        icon={<HistoryIcon className="size-4 text-muted" />}
        title={t('contextMenu.reopenClosedTab', 'Reopen Closed Tab')}
      />

      <Separator />

      <ActionButton
        onPress={handleClose}
        icon={<X className="size-4 text-muted" />}
        title={t('contextMenu.closeTab', 'Close Tab')}
      />

      <ActionButton
        onPress={handleForceClose}
        icon={<X className="size-4 text-danger" />}
        title={t('contextMenu.closeForce', 'Close (Bypass Confirm)')}
      />

      <ActionButton
        onPress={handleCloseOthers}
        isDisabled={!canCloseOthers}
        icon={<BroomIcon className="size-4 text-muted" />}
        title={t('contextMenu.closeOtherTabs', 'Close Other Tabs')}
      />

      <ActionButton
        onPress={handleCloseRight}
        isDisabled={!canCloseRight}
        icon={<DoubleAltArrowRightIcon className="size-4 text-muted" />}
        title={t('contextMenu.closeTabsRight', 'Close Tabs to the Right')}
      />
    </div>
  );
});

export default TabContextMenu;
