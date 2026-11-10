import {Button} from '@heroui/react';
import {isLinuxPortable} from '@lynx/utils/hooks';
import {Power_Icon} from '@lynx_assets/icons';
import applicationIpc from '@lynx_shared/ipc/application';
import {useTranslation} from '@lynx_shared/localization';
import {Forward2Icon, RestartIcon} from '@solar-icons/react/bold-duotone';
import {memo} from 'react';

import {hideContextWindow, useFocus} from '../Shared';
import ConfirmElement from './ConfirmElement';

/**
 * Component for the "Close App" confirmation dialog.
 * Allows the user to exit, restart (if not portable), or cancel.
 */
const CloseApp = memo(() => {
  const {t} = useTranslation();
  const onRestart = () => applicationIpc.send.changeWinState('restart');
  const onClose = () => applicationIpc.send.changeWinState('close');

  const focusRef = useFocus();

  return (
    <ConfirmElement
      buttons={
        <>
          <Button size="sm" variant="secondary" onPress={hideContextWindow} className="w-auto min-w-20 px-3">
            <Forward2Icon className="rotate-180 shrink-0 size-3.5" />
            {t('contextMenu.confirmExitStay', 'Stay')}
          </Button>
          <div className="flex items-center gap-2">
            {!isLinuxPortable && (
              <Button size="sm" onPress={onRestart} variant="danger-soft" className="w-auto min-w-24 px-3">
                <RestartIcon className="shrink-0 size-3.5" />
                {t('contextMenu.confirmExitRestart', 'Restart')}
              </Button>
            )}
            <Button
              size="sm"
              ref={focusRef}
              variant="danger"
              autoFocus={true}
              onPress={onClose}
              className="w-auto min-w-22 px-3">
              <Power_Icon className="shrink-0 size-3.5" />
              {t('contextMenu.confirmExitButton', 'Exit')}
            </Button>
          </div>
        </>
      }
      confirmName="closeConfirm"
      title={t('contextMenu.confirmExitTitle', 'Confirm Exit')}
      enabledTitle={t('contextMenu.alwaysExitWithoutConfirm', 'Always exit without confirmation')}
    />
  );
});

export default CloseApp;
