import {Button, Modal} from '@heroui/react';
import {useTranslation} from '@lynx_shared/localization';
import {ShieldWarningIcon} from '@solar-icons/react/bold-duotone';
import {Dispatch, memo, SetStateAction} from 'react';

import TabModal from '../../../../../TabModal';

export interface LocateWarningModalProps {
  /** Enables or disables the visibility of the modal. */
  isOpen: boolean;
  /** Sets the state of the modal's visibility. */
  setIsOpen: Dispatch<SetStateAction<boolean>>;
}

/**
 * Warning modal displayed when a user attempts to select the application's root data directory for card storage.
 * Prevents accidental data loss by warning the user to pick a different folder.
 */
function LocateWarningModal({isOpen, setIsOpen}: LocateWarningModalProps) {
  const {t} = useTranslation();
  const onClose = () => setIsOpen(false);

  return (
    <TabModal size="sm" isOpen={isOpen} onOpenChange={setIsOpen}>
      <Modal.CloseTrigger onPress={onClose} />
      <Modal.Header>
        <Modal.Heading className="flex flex-row items-center gap-x-2 text-warning-soft-foreground">
          <ShieldWarningIcon className="size-8" />
          <span className="font-bold">{t('card.installModal.installDirTitle', 'Installation Directory')}</span>
        </Modal.Heading>
      </Modal.Header>

      <Modal.Body>
        {t(
          'card.installModal.installDirWarning',
          "Saving data to an application's installation directory can result in data loss." +
            ' Please move your data to a different folder.',
        )}
      </Modal.Body>

      <Modal.Footer>
        <Button onPress={onClose} variant="secondary" fullWidth>
          {t('common.close', 'Close')}
        </Button>
      </Modal.Footer>
    </TabModal>
  );
}

export default memo(LocateWarningModal);
