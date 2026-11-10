import {Button, Description, Popover} from '@heroui/react';
import ptyIpc from '@lynx_shared/ipc/pty';
import {useTranslation} from '@lynx_shared/localization';
import {RestartIcon} from '@solar-icons/react/bold-duotone';
import {ArrowRightIcon, CheckReadIcon} from '@solar-icons/react/line-duotone';
import {memo, RefObject, useEffect, useRef, useState} from 'react';

import {XTermAPI} from '../../../../../../useXTerm';

export interface TerminalFooterProps {
  cardID: string;
  xtermRef: RefObject<XTermAPI | null>;
  onDoneTerminal: () => void;
  restartTerminal: RefObject<(() => void) | null>;
}

/**
 * Terminal-specific footer actions containing restart and completion confirmation popovers.
 */
function TerminalFooter({cardID, xtermRef, onDoneTerminal, restartTerminal}: TerminalFooterProps) {
  const {t} = useTranslation();
  const [isRestartOpen, setIsRestartOpen] = useState<boolean>(false);
  const [isNextOpen, setIsNextOpen] = useState<boolean>(false);

  const isRestartingRef = useRef<boolean>(false);

  useEffect(() => {
    const offExit = ptyIpc.onExit(id => {
      if (isRestartingRef.current) {
        isRestartingRef.current = false;
      } else if (id === cardID) {
        setIsNextOpen(true);
      }
    });
    return () => offExit();
  }, [cardID]);

  const handleRestart = () => {
    isRestartingRef.current = true;
    if (xtermRef.current) {
      xtermRef.current.terminal.reset();
      xtermRef.current.fit();
    }
    restartTerminal.current?.();
    if (xtermRef.current?.terminal) {
      ptyIpc.resize(cardID, xtermRef.current.terminal.cols, xtermRef.current.terminal.rows);
    }
    setIsRestartOpen(false);
  };

  const handleNext = () => {
    setIsNextOpen(false);
    onDoneTerminal();
  };

  return (
    <>
      <Popover isOpen={isRestartOpen} onOpenChange={setIsRestartOpen}>
        <Button variant="danger" className="flex-1">
          <RestartIcon className="size-4" />
          {t('card.installModal.restartTerminal', 'Restart Terminal')}
        </Button>
        <Popover.Content placement="top" className="max-w-xs gap-y-2">
          <Popover.Dialog>
            <Popover.Arrow />
            <Popover.Heading>{t('card.installModal.confirmRestartTitle', 'Confirm Terminal Restart')}</Popover.Heading>
            <Description className="mt-2">
              {t(
                'card.installModal.confirmRestartDesc',
                'Are you sure you want to restart the terminal and run commands again?',
              )}
            </Description>
            <Button size="sm" className="mt-2" variant="danger" onPress={handleRestart} fullWidth>
              <RestartIcon className="size-3.5" />
              {t('common.restart', 'Restart')}
            </Button>
          </Popover.Dialog>
        </Popover.Content>
      </Popover>

      <Popover isOpen={isNextOpen} onOpenChange={setIsNextOpen}>
        <Button variant="primary" className="flex-1">
          {t('common.next', 'Next')}
          <ArrowRightIcon className="size-4" />
        </Button>
        <Popover.Content placement="top" className="max-w-xs gap-y-2">
          <Popover.Dialog>
            <Popover.Arrow />
            <Popover.Heading>
              {t('card.installModal.installCompleteQuestion', 'Installation complete?')}
            </Popover.Heading>
            <Description className="mt-2">
              {t(
                'card.installModal.installCompleteDesc',
                'Please confirm that all commands finished successfully without any errors.',
              )}
            </Description>
            <Button size="sm" className="mt-2" variant="primary" onPress={handleNext} fullWidth>
              <CheckReadIcon className="size-4" />
              {t('card.installModal.allGood', 'All good')}
            </Button>
          </Popover.Dialog>
        </Popover.Content>
      </Popover>
    </>
  );
}

export default memo(TerminalFooter);
