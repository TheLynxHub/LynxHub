import {Button, ButtonGroup, ModalFooter} from '@heroui/react';
import applicationIpc from '@lynx_shared/ipc/application';
import filesIpc from '@lynx_shared/ipc/files';
import ptyIpc from '@lynx_shared/ipc/pty';
import {useTranslation} from '@lynx_shared/localization';
import {DownloadIcon, FolderOpenIcon, RestartIcon} from '@solar-icons/react/bold-duotone';
import {ArrowRightIcon, CheckReadIcon} from '@solar-icons/react/line-duotone';
import {X} from 'lucide-react';
import {memo, RefObject, useCallback} from 'react';

import {XTermAPI} from '../../../../../useXTerm';
import {useCardStore} from '../../../../store';
import LocateWarningModal from '../components/LocateWarningModal';
import InstallStepper from '../Stepper';
import {selectCanContinue, useInstallStore} from '../store';
import TerminalFooter from '../views/TerminalView/TerminalFooter';

export interface InstallFooterProps {
  handleClose: () => void;
  stepper: InstallStepper;
  xtermRef: RefObject<XTermAPI | null>;
}

/**
 * Dynamic footer component handling user actions, navigation transitions, and step-specific action controls.
 */
function InstallFooter({handleClose, stepper, xtermRef}: InstallFooterProps) {
  const {t} = useTranslation();
  const cardId = useCardStore(st => st.id);

  const body = useInstallStore(s => s.body);
  const doneAll = useInstallStore(s => s.doneAll);
  const startClone = useInstallStore(s => s.startClone);
  const disableSelectDir = useInstallStore(s => s.disableSelectDir);
  const progressInfo = useInstallStore(s => s.progressInfo);
  const urlToDownload = useInstallStore(s => s.urlToDownload);
  const locateWarnIsOpen = useInstallStore(s => s.locateWarnIsOpen);
  const canContinue = useInstallStore(selectCanContinue);

  const resolveStarter = useInstallStore(s => s.resolveStarter);
  const resolveUserInput = useInstallStore(s => s.resolveUserInput);
  const resolveTerminal = useInstallStore(s => s.resolveTerminal);
  const updateState = useInstallStore(s => s.updateState);
  const setLocateWarnIsOpen = useInstallStore(s => s.setLocateWarnIsOpen);
  const triggerRestartTerminal = useInstallStore(s => s.triggerRestartTerminal);

  const onDoneTerminal = useCallback(() => {
    ptyIpc.stop(cardId);
    resolveTerminal();
  }, [cardId, resolveTerminal]);

  const handleLocate = useCallback(() => {
    filesIpc.openDlg({properties: ['openDirectory']}).then(targetDirectory => {
      if (targetDirectory) {
        applicationIpc.invoke.isValidDataPath(targetDirectory).then(isAppDir => {
          if (isAppDir) {
            setLocateWarnIsOpen(true);
          } else {
            resolveStarter({chosen: 'locate', targetDirectory});
          }
        });
      }
    });
  }, [resolveStarter, setLocateWarnIsOpen]);

  const handleNextStep = useCallback(() => {
    void stepper.nextStep();
  }, [stepper]);

  const handleRetryDownload = useCallback(() => {
    stepper.retryDownload();
  }, [stepper]);

  const renderButtons = () => {
    const isSuccess = doneAll.type === 'success';
    const isDone = body === 'done';

    return (
      <>
        <Button
          className="flex-1"
          onPress={handleClose}
          variant={!isDone ? 'danger-soft' : isSuccess ? 'primary' : 'secondary'}>
          {isDone && isSuccess ? <CheckReadIcon className="size-5" /> : <X className="size-3.5" />}
          {!isDone
            ? t('common.cancel', 'Cancel')
            : isSuccess
              ? t('common.finish', 'Finish')
              : t('common.close', 'Close')}
        </Button>

        {body === 'terminal' && (
          <TerminalFooter
            cardID={cardId}
            xtermRef={xtermRef}
            onDoneTerminal={onDoneTerminal}
            restartTerminal={{current: triggerRestartTerminal}}
          />
        )}

        {body === 'starter' && (
          <>
            {!disableSelectDir && (
              <Button className="flex-1" variant="secondary" onPress={handleLocate}>
                <FolderOpenIcon />
                {t('card.installModal.locate', 'Locate')}
              </Button>
            )}
            <Button className="flex-1" onPress={() => resolveStarter({chosen: 'install'})}>
              {t('card.installModal.startInstall', 'Start Installation')}
              <ArrowRightIcon className="size-4" />
            </Button>
          </>
        )}

        {body === 'clone' && !startClone && (
          <Button className="flex-1" isDisabled={!canContinue} onPress={() => updateState({startClone: true})}>
            <DownloadIcon className="size-4" />
            {t('common.download', 'Download')}
          </Button>
        )}

        {body === 'user-input' && (
          <Button className="flex-1" isDisabled={!canContinue} onPress={resolveUserInput}>
            {t('common.next', 'Next')}
            <ArrowRightIcon className="size-4" />
          </Button>
        )}

        {body === 'extension-custom' && (
          <Button className="flex-1" onPress={handleNextStep}>
            {t('common.next', 'Next')}
            <ArrowRightIcon className="size-4" />
          </Button>
        )}

        {progressInfo?.stage === 'failed' && urlToDownload && (
          <Button className="flex-1" variant="secondary" onPress={handleRetryDownload}>
            <RestartIcon className="size-4" />
            {t('common.tryAgain', 'Try Again')}
          </Button>
        )}
      </>
    );
  };

  return (
    <ModalFooter>
      <LocateWarningModal isOpen={locateWarnIsOpen} setIsOpen={setLocateWarnIsOpen} />
      <ButtonGroup fullWidth>{renderButtons()}</ButtonGroup>
    </ModalFooter>
  );
}

export default memo(InstallFooter);
