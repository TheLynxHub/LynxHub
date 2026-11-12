import {useTranslation} from '@lynx_shared/localization';
import {AltArrowUpIcon} from '@solar-icons/react/linear/alt-arrow-up';
import {memo, useEffect, useState} from 'react';

import TerminalCommand, {CommandStatus} from '../commandDetection/TerminalCommand';

type TerminalStickyScrollProps = {
  command: TerminalCommand | null;
  status: CommandStatus | null;
  duration?: number;
  onScrollToCommand: () => void;
};

function formatStickyDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.floor((ms % 60_000) / 1000);
  return `${minutes}m ${seconds}s`;
}

function getStatusDotClass(status: CommandStatus | null): string {
  switch (status) {
    case 'running':
      return 'bg-accent animate-pulse';
    case 'success':
      return 'bg-success';
    case 'failed':
      return 'bg-danger';
    default:
      return 'bg-muted';
  }
}

/**
 * Sticky header overlay pinned at the top of the terminal viewport when scrolling through long command outputs.
 * Clicking the bar jumps back to the command's prompt line.
 */
const TerminalStickyScroll = memo(({command, status, duration, onScrollToCommand}: TerminalStickyScrollProps) => {
  const {t} = useTranslation();
  const [liveElapsed, setLiveElapsed] = useState<number>(0);

  useEffect(() => {
    if (status !== 'running' || !command?.startTime) {
      setLiveElapsed(0);
      return;
    }

    const startTime = command.startTime;
    setLiveElapsed(Date.now() - startTime);

    const timer = setInterval(() => {
      setLiveElapsed(Date.now() - startTime);
    }, 500);

    return () => clearInterval(timer);
  }, [command, status]);

  if (!command) return null;

  const displayDuration = status === 'running' ? liveElapsed : duration;
  const jumpLabel = t('terminal.stickyScroll.scrollToCommand', 'Jump to command prompt');

  return (
    <button
      className={
        'group absolute inset-x-0 top-0 z-20 flex w-full cursor-pointer items-center justify-between gap-2 ' +
        'border-b border-border bg-surface/90 px-3 py-1 text-left font-JetBrainsMono text-xs ' +
        'shadow-xs backdrop-blur-md transition-colors select-none hover:bg-surface-secondary/90'
      }
      dir="ltr"
      type="button"
      title={jumpLabel}
      aria-label={jumpLabel}
      onClick={onScrollToCommand}>
      <span className="flex min-w-0 items-center gap-2">
        <span className={`size-2 shrink-0 rounded-full ${getStatusDotClass(status)}`} />
        <span className="truncate text-foreground">{command.command}</span>
      </span>

      <span className="flex shrink-0 items-center gap-1.5">
        {displayDuration !== undefined && (
          <span className="rounded-md bg-surface-secondary px-1.5 py-0.5 text-[11px] text-muted">
            {formatStickyDuration(displayDuration)}
          </span>
        )}
        <AltArrowUpIcon className="size-3.5 text-muted transition-colors group-hover:text-foreground" />
      </span>
    </button>
  );
});

export default TerminalStickyScroll;
