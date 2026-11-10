import {Button, ButtonGroup, Description, Popover, Spinner, useOverlayState} from '@heroui/react';
import gitIpc from '@lynx_shared/ipc/git';
import {useTranslation} from '@lynx_shared/localization';
import AddBreadcrumb_Renderer from '@lynx_shared/sentry/Breadcrumbs';
import {useCallback, useState} from 'react';

import {topToast} from '../../../../../layouts/ToastProviders';

interface ResetShallowProps {
  isShallow: boolean;
  dir: string;
  refreshData: () => void;
  title: string;
}

export default function ResetShallow({isShallow, dir, refreshData, title}: ResetShallowProps) {
  const {t} = useTranslation();
  const [isLoadingShallow, setIsLoadingShallow] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isStashingDrop, setIsStashingDrop] = useState(false);

  const resetDialog = useOverlayState();
  const shallowDialog = useOverlayState();

  const handleUnShallow = useCallback(async () => {
    AddBreadcrumb_Renderer(`unShallow: ${title}`);
    shallowDialog.close();
    setIsLoadingShallow(true);

    try {
      await gitIpc.unShallow(dir);
      topToast.success(t('card.modals.git.unshallowSuccess', 'Successfully unshallowed the repository.'));
      refreshData();
    } catch {
      topToast.danger(t('card.modals.git.unshallowFail', 'Failed to unshallow the repository.'));
    } finally {
      setIsLoadingShallow(false);
    }
  }, [dir, title, refreshData, shallowDialog, t]);

  const handleResetHard = useCallback(async () => {
    AddBreadcrumb_Renderer(`Reset Hard: ${title}`);
    resetDialog.close();
    setIsResetting(true);

    try {
      await gitIpc.resetHard(dir);
      topToast.success(
        t('card.modals.git.resetSuccess', 'Successfully reset the repository to its last committed state.'),
      );
      refreshData();
    } catch {
      topToast.danger(t('card.modals.git.resetFail', 'Failed to reset the repository.'));
    } finally {
      setIsResetting(false);
    }
  }, [dir, title, refreshData, resetDialog, t]);

  const handleStashDrop = useCallback(async () => {
    AddBreadcrumb_Renderer(`Stash Drop: ${title}`);
    setIsStashingDrop(true);

    try {
      const result = await gitIpc.stashDrop(dir);
      topToast[result.type](result.message);
    } catch (error: any) {
      topToast.danger(error.message || t('card.modals.git.stashDropFail', 'Stash drop failed'));
    } finally {
      setIsStashingDrop(false);
    }
  }, [dir, title]);

  return (
    <ButtonGroup fullWidth>
      <Popover isOpen={resetDialog.isOpen} onOpenChange={resetDialog.setOpen}>
        <Button className="flex-1" variant="danger-soft" isPending={isResetting} fullWidth>
          {isResetting ? <Spinner size="sm" color="current" /> : t('card.modals.git.resetHard', 'Reset Hard')}
        </Button>
        <Popover.Content>
          <Popover.Dialog>
            <Popover.Arrow />
            <Popover.Heading>{t('card.modals.git.resetHardConfirm', 'Reset Hard Confirmation')}</Popover.Heading>
            <div className="flex flex-col gap-y-2">
              <Description>{t('card.modals.git.resetHardDesc', 'Any changes will be discarded.')}</Description>
              <Button size="sm" variant="danger-soft" onPress={handleResetHard} fullWidth>
                {t('card.modals.git.confirmReset', 'Confirm Reset')}
              </Button>
            </div>
          </Popover.Dialog>
        </Popover.Content>
      </Popover>

      {isShallow && (
        <Popover isOpen={shallowDialog.isOpen} onOpenChange={shallowDialog.setOpen}>
          <Button className="flex-1" variant="secondary" isPending={isLoadingShallow} fullWidth>
            {isLoadingShallow ? <Spinner size="sm" color="current" /> : t('card.modals.git.unshallow', 'UnShallow')}
          </Button>
          <Popover.Content>
            <Popover.Dialog>
              <Popover.Arrow />
              <Popover.Heading>{t('card.modals.git.unshallowConfirm', 'UnShallow Confirmation.')}</Popover.Heading>
              <div className="flex flex-col gap-y-2">
                <Description>
                  {t('card.modals.git.unshallowDesc', 'May increase disk/data usage. Proceed if needed.')}
                </Description>
                <Button size="sm" variant="secondary" onPress={handleUnShallow} fullWidth>
                  {t('card.modals.git.confirmUnshallow', 'Confirm Unshallow')}
                </Button>
              </div>
            </Popover.Dialog>
          </Popover.Content>
        </Popover>
      )}

      <Button className="flex-1" variant="tertiary" onPress={handleStashDrop} isPending={isStashingDrop} fullWidth>
        {isStashingDrop ? <Spinner size="sm" color="current" /> : t('card.modals.git.stashDrop', 'Stash & Drop')}
      </Button>
    </ButtonGroup>
  );
}
