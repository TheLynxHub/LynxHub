import {Button, Popover, Spinner} from '@heroui/react';
import {useTranslation} from '@lynx_shared/localization';
import {
  DownloadMinimalisticIcon,
  InfoCircleIcon,
  LockIcon,
  LockUnlockedIcon,
  TrashBin2Icon,
} from '@solar-icons/react/bold-duotone';
import {X} from 'lucide-react';
import {memo} from 'react';

type RemoveButtonProps = {
  isDisabled: boolean;
  name: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onDeletePerman: () => void;
  onMoveToTrash: () => void;
};

export const RemoveButton = memo(
  ({isDisabled, name, isOpen, onOpenChange, onDeletePerman, onMoveToTrash}: RemoveButtonProps) => {
    const {t} = useTranslation();
    const removeLabel = t('card.modals.extensions.removeExtension', 'Remove Extension');

    if (isDisabled) {
      return (
        <Button size="sm" isDisabled={true} variant="danger-soft" aria-label={removeLabel} isIconOnly>
          <TrashBin2Icon className="size-4" />
        </Button>
      );
    }

    return (
      <Popover isOpen={isOpen} onOpenChange={onOpenChange}>
        <Button size="sm" variant="danger-soft" aria-label={removeLabel} isIconOnly>
          <TrashBin2Icon className="size-4" />
        </Button>
        <Popover.Content>
          <Popover.Dialog>
            <Popover.Heading>{t('card.modals.extensions.deletePrompt', 'Delete {{name}}', {name})}</Popover.Heading>
            <div className="mt-2 flex gap-x-1">
              <Button size="sm" variant="secondary" onPress={onMoveToTrash}>
                <TrashBin2Icon />
                {t('card.modals.extensions.moveToTrash', 'Move to trash')}
              </Button>
              <Button size="sm" variant="danger-soft" onPress={onDeletePerman}>
                <X className="size-3.5" />
                {t('card.modals.extensions.deletePermanently', 'Delete permanently')}
              </Button>
            </div>
          </Popover.Dialog>
        </Popover.Content>
      </Popover>
    );
  },
);

type UpdateButtonProps = {
  status: 'available' | 'initializing' | 'updated' | 'updating';
  onPress?: () => void;
};

export const UpdateButton = memo(({status, onPress}: UpdateButtonProps) => {
  const {t} = useTranslation();

  switch (status) {
    case 'available':
      return (
        <Button size="sm" variant="primary" onPress={onPress}>
          <DownloadMinimalisticIcon />
          {t('card.modals.extensions.available', 'Available')}
        </Button>
      );
    case 'initializing':
      return <Spinner size="sm" className="flex" />;
    case 'updated':
      return (
        <Button size="sm" variant="secondary" isDisabled>
          {t('card.modals.extensions.updated', 'Updated')}
        </Button>
      );
    case 'updating':
      return (
        <Button size="sm" variant="tertiary" isPending>
          <Spinner size="sm" color="current" />
        </Button>
      );
  }
});

type DisableButtonProps = {
  isDisabled: boolean;
  isLoading?: boolean;
  onPress?: () => void;
  isActionDisabled?: boolean;
};

export const DisableButton = memo(({isDisabled, isLoading, onPress, isActionDisabled}: DisableButtonProps) => {
  const {t} = useTranslation();

  if (isActionDisabled) {
    return (
      <Button
        size="sm"
        isDisabled={true}
        variant="tertiary"
        isPending={isLoading}
        aria-label={t('common.info', 'Extension Information')}
        isIconOnly>
        {isLoading ? <Spinner size="sm" color="current" /> : <InfoCircleIcon className="size-5" />}
      </Button>
    );
  }

  return (
    <Button
      aria-label={
        isDisabled
          ? t('card.modals.extensions.enableExtension', 'Enable Extension')
          : t('card.modals.extensions.disableExtension', 'Disable Extension')
      }
      size="sm"
      onPress={onPress}
      variant={isDisabled ? 'tertiary' : 'secondary'}
      isIconOnly>
      {isDisabled ? <LockIcon className="size-4" /> : <LockUnlockedIcon className="size-4" />}
    </Button>
  );
});
