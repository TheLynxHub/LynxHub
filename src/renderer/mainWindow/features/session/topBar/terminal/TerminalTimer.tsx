import {Chip} from '@heroui/react';
import {XTermAPI} from '@lynx/components/useXTerm';
import {useTranslation} from '@lynx_shared/localization';
import {CheckCircleIcon, CloseCircleIcon, StopwatchIcon} from '@solar-icons/react/bold-duotone';
import {IDisposable} from '@xterm/xterm';
import {memo, RefObject, useEffect, useState} from 'react';

type ExecTimerState =
  {status: 'idle'} | {status: 'running'; startedAt: number} | {status: 'finished'; exitCode?: number; duration: number};

type Props = {
  /**
   * Reference to the active xterm API instance for shell integration events.
   */
  xtermRef: RefObject<XTermAPI | null>;
};

/**
 * Displays live command execution duration and completion status from shell integration.
 */
const TerminalTimer = memo(({xtermRef}: Props) => {
  const {t} = useTranslation();
  const [execState, setExecState] = useState<ExecTimerState>({status: 'idle'});
  const [runningMs, setRunningMs] = useState(0);

  // Subscribe to shell integration command execution lifecycle
  useEffect(() => {
    const disposables: IDisposable[] = [];
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let attached = false;

    const tryAttach = (): boolean => {
      if (attached) return true;
      const api = xtermRef.current;
      const addon = api?.shellIntegrationAddon;
      if (!api || !addon) return false;

      attached = true;

      const lastCmd = api.commandDetectionStore?.getLastCommand();
      if (lastCmd?.status === 'running' && lastCmd.startTime) {
        setExecState({status: 'running', startedAt: lastCmd.startTime});
      } else if (lastCmd && lastCmd.status !== 'idle') {
        setExecState({status: 'finished', exitCode: lastCmd.exitCode, duration: lastCmd.duration ?? 0});
      }

      disposables.push(
        addon.onCommandExecuted(() => {
          setRunningMs(0);
          setExecState({status: 'running', startedAt: Date.now()});
        }),
      );
      disposables.push(
        addon.onCommandFinished(({exitCode, duration}) => {
          setExecState({status: 'finished', exitCode, duration});
        }),
      );

      return true;
    };

    if (!tryAttach()) {
      pollTimer = setInterval(() => {
        if (tryAttach() && pollTimer !== null) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
      }, 100);
    }

    return () => {
      if (pollTimer !== null) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      for (const d of disposables) {
        d.dispose();
      }
      disposables.length = 0;
    };
  }, [xtermRef]);

  // Live 100ms ticker while a command is executing
  useEffect(() => {
    if (execState.status !== 'running') return;
    const {startedAt} = execState;
    setRunningMs(Date.now() - startedAt);
    const intervalId = setInterval(() => {
      setRunningMs(Date.now() - startedAt);
    }, 100);

    return () => clearInterval(intervalId);
  }, [execState]);

  if (execState.status === 'idle') return null;

  if (execState.status === 'running') {
    const seconds = (runningMs / 1000).toFixed(1);
    return (
      <Chip size="sm" variant="soft" color="accent" className="mx-1.5 shrink-0 whitespace-nowrap">
        <StopwatchIcon className="size-3.5 animate-pulse" />
        <Chip.Label className="tabular-nums">
          {t('terminal.timer.running', 'Running: {duration}s', {duration: seconds})}
        </Chip.Label>
      </Chip>
    );
  }

  if (execState.exitCode === undefined) {
    return (
      <Chip size="sm" variant="soft" color="default" className="mx-1.5 shrink-0 whitespace-nowrap">
        <CloseCircleIcon className="size-3.5" />
        <Chip.Label>{t('terminal.timer.cancelled', 'Cancelled')}</Chip.Label>
      </Chip>
    );
  }

  const isSuccess = execState.exitCode === 0;
  const seconds = (execState.duration / 1000).toFixed(1);

  return (
    <Chip
      size="sm"
      variant="soft"
      color={isSuccess ? 'success' : 'danger'}
      className="mx-1.5 shrink-0 whitespace-nowrap">
      {isSuccess ? <CheckCircleIcon className="size-3.5" /> : <CloseCircleIcon className="size-3.5" />}
      <Chip.Label className="tabular-nums">
        {t('terminal.timer.took', 'Took {duration}s', {duration: seconds})}
      </Chip.Label>
    </Chip>
  );
});

TerminalTimer.displayName = 'TerminalTimer';

export default TerminalTimer;
