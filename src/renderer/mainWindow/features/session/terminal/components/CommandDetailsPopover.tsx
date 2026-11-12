import {Button, Chip, Popover, Separator} from '@heroui/react';
import {topToast} from '@lynx/layouts/ToastProviders';
import {terminalLineEnding} from '@lynx_common/utils';
import ptyIpc from '@lynx_shared/ipc/pty';
import {useTranslation} from '@lynx_shared/localization';
import {
  CheckCircleIcon,
  CloseCircleIcon,
  CopyIcon,
  DocumentTextIcon,
  RestartIcon,
  StopwatchIcon,
} from '@solar-icons/react/bold-duotone';
import {Terminal} from '@xterm/xterm';
import {useCallback, useEffect, useMemo, useState} from 'react';

import TerminalCommand from '../commandDetection/TerminalCommand';

type CommandDetailsPopoverProps = {
  ptyId: string;
  terminal: Terminal | null;
  command: TerminalCommand | null;
  anchorRect: DOMRect | null;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  canRerun?: boolean;
};

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(2)}s`;
  const minutes = Math.floor(ms / 60_000);
  const seconds = ((ms % 60_000) / 1000).toFixed(1);
  return `${minutes}m ${seconds}s`;
}

/**
 * Displays command execution metadata (command text, duration, exit status)
 * and isolated actions (copy command, copy output only, re-run) when clicking a gutter marker.
 */
export function CommandDetailsPopover({
  ptyId,
  terminal,
  command,
  anchorRect,
  isOpen,
  onOpenChange,
  canRerun = true,
}: CommandDetailsPopoverProps) {
  const {t} = useTranslation();
  const [statusTick, setStatusTick] = useState(0);

  // Refresh popover metrics if a running command finishes while open
  useEffect(() => {
    if (!isOpen || !command) return;
    const disposable = command.onStatusChange(() => {
      setStatusTick(tick => tick + 1);
    });
    return () => disposable.dispose();
  }, [isOpen, command]);

  const commandOutput = useMemo(() => {
    if (!isOpen || !terminal || !command || command.status === 'running' || command.disposed) {
      return undefined;
    }
    return command.getOutput(terminal);
  }, [isOpen, terminal, command, statusTick]);

  const statusMeta = useMemo(() => {
    if (!command) {
      return {color: 'default' as const, label: '', icon: null};
    }

    switch (command.status) {
      case 'success':
        return {
          color: 'success' as const,
          label: t('terminal.commandPopover.statusSuccess', '{code} (Success)', {
            code: String(command.exitCode ?? 0),
          }),
          icon: <CheckCircleIcon className="size-3.5" />,
        };
      case 'failed':
        return {
          color: 'danger' as const,
          label: t('terminal.commandPopover.statusFailed', '{code} (Failed)', {
            code: String(command.exitCode ?? 1),
          }),
          icon: <CloseCircleIcon className="size-3.5" />,
        };
      case 'running':
        return {
          color: 'accent' as const,
          label: t('terminal.commandPopover.statusRunning', 'Running'),
          icon: <StopwatchIcon className="size-3.5" />,
        };
      default:
        return {
          color: 'default' as const,
          label: t('terminal.commandPopover.statusCancelled', 'Cancelled'),
          icon: <CloseCircleIcon className="size-3.5" />,
        };
    }
  }, [command, statusTick, t]);

  const copyText = useCallback(
    async (text: string, successMessage: string) => {
      try {
        await navigator.clipboard.writeText(text);
        topToast.success(successMessage);
        onOpenChange(false);
      } catch (e) {
        console.error('Failed to copy to clipboard:', e);
        topToast.warning(t('common.copyFail', 'Failed to copy. Please try again.'));
      }
    },
    [onOpenChange, t],
  );

  const handleCopyCommand = useCallback(() => {
    if (!command?.command) return;
    void copyText(command.command, t('terminal.commandPopover.commandCopied', 'Command copied to clipboard'));
  }, [command, copyText, t]);

  const handleCopyOutput = useCallback(() => {
    if (!commandOutput) return;
    void copyText(commandOutput, t('terminal.commandPopover.outputCopied', 'Command output copied to clipboard'));
  }, [commandOutput, copyText, t]);

  const handleRerun = useCallback(() => {
    if (!canRerun || !command?.command.trim()) return;
    ptyIpc.write(ptyId, command.command + terminalLineEnding);
    onOpenChange(false);
    terminal?.focus();
  }, [canRerun, command, ptyId, onOpenChange, terminal]);

  const hasCommandText = Boolean(command?.command.trim());
  const hasOutput = Boolean(commandOutput && commandOutput.length > 0);
  const durationLabel = command?.duration !== undefined ? formatDuration(command.duration) : '—';

  const triggerStyle = anchorRect
    ? {
        left: `${anchorRect.left}px`,
        top: `${anchorRect.top}px`,
        width: `${Math.max(anchorRect.width, 1)}px`,
        height: `${Math.max(anchorRect.height, 1)}px`,
      }
    : {left: '0px', top: '0px', width: '0px', height: '0px'};

  return (
    <Popover onOpenChange={onOpenChange} isOpen={isOpen && Boolean(command && anchorRect)}>
      <Popover.Trigger
        tabIndex={-1}
        aria-hidden="true"
        style={triggerStyle}
        className="pointer-events-none fixed opacity-0"
      />
      <Popover.Content offset={10} placement="right" className="w-80 max-w-[calc(100vw-2rem)]">
        <Popover.Dialog className="flex flex-col gap-3">
          <Popover.Arrow />

          <div className="flex items-center justify-between gap-2">
            <Popover.Heading className="text-sm font-semibold">
              {t('terminal.commandPopover.title', 'Command Details')}
            </Popover.Heading>
            {command && (
              <Chip size="sm" variant="soft" color={statusMeta.color}>
                {statusMeta.icon}
                <Chip.Label>{statusMeta.label}</Chip.Label>
              </Chip>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-xs text-muted">{t('terminal.commandPopover.command', 'Command')}</span>
            <pre
              className={
                'max-h-24 overflow-y-auto rounded-lg border border-border bg-surface-secondary ' +
                'px-2.5 py-2 text-start font-JetBrainsMono text-xs break-all whitespace-pre-wrap text-foreground'
              }
              dir="ltr">
              {command?.command || t('terminal.commandPopover.emptyCommand', '(empty)')}
            </pre>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 text-muted">
              <StopwatchIcon className="size-3.5" />
              {t('terminal.commandPopover.duration', 'Duration')}
            </span>
            <span dir="ltr" className="font-JetBrainsMono font-medium text-foreground">
              {durationLabel}
            </span>
          </div>

          <Separator />

          <div className="flex flex-col gap-1.5">
            <div className="grid grid-cols-2 gap-1.5">
              <Button size="sm" variant="secondary" onPress={handleCopyCommand} isDisabled={!hasCommandText}>
                <CopyIcon className="size-3.5 shrink-0" />
                {t('terminal.commandPopover.copyCommand', 'Copy Command')}
              </Button>
              <Button size="sm" variant="secondary" isDisabled={!hasOutput} onPress={handleCopyOutput}>
                <DocumentTextIcon className="size-3.5 shrink-0" />
                {t('terminal.commandPopover.copyOutput', 'Copy Output Only')}
              </Button>
            </div>
            {canRerun && (
              <Button size="sm" variant="primary" onPress={handleRerun} isDisabled={!hasCommandText} fullWidth>
                <RestartIcon className="size-3.5 shrink-0" />
                {t('terminal.commandPopover.rerun', 'Re-run')}
              </Button>
            )}
          </div>
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  );
}

export default CommandDetailsPopover;
