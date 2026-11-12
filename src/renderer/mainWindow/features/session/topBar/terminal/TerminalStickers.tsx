import {Button, Chip, Input, Popover, Separator} from '@heroui/react';
import LynxTooltip from '@lynx/components/LynxTooltip';
import {XTermAPI} from '@lynx/components/useXTerm';
import {useTerminalState} from '@lynx/redux/reducers/terminal';
import {useTranslation} from '@lynx_shared/localization';
import {
  BookmarkIcon,
  CloseCircleIcon,
  PinIcon,
  StickerSquareIcon,
  StopwatchIcon,
} from '@solar-icons/react/bold-duotone';
import {IDisposable} from '@xterm/xterm';
import {RefObject, useCallback, useEffect, useState} from 'react';

import {TerminalSticker, TerminalStickerTone, TerminalStickerType} from '../../terminal/stickers/TermStickersStore';

type Props = {xtermRef: RefObject<XTermAPI | null>};
type SelectionTarget = {line: number; col: number; text: string};

const TONES: {value: TerminalStickerTone; dotClass: string}[] = [
  {value: 'accent', dotClass: 'bg-accent'},
  {value: 'success', dotClass: 'bg-success'},
  {value: 'warning', dotClass: 'bg-warning'},
  {value: 'danger', dotClass: 'bg-danger'},
  {value: 'default', dotClass: 'bg-muted'},
];

/**
 * Top bar control to pin Terminal Stickers (notes, badges, timers) onto the active terminal buffer
 * and manage existing stickers.
 */
export default function TerminalStickers({xtermRef}: Props) {
  const {t} = useTranslation();
  const enabled = useTerminalState('termStickers') ?? true;

  const [isOpen, setIsOpen] = useState(false);
  const [stickers, setStickers] = useState<TerminalSticker[]>([]);
  const [stickerType, setStickerType] = useState<TerminalStickerType>('note');
  const [tone, setTone] = useState<TerminalStickerTone>('accent');
  const [label, setLabel] = useState('');
  const [selectionTarget, setSelectionTarget] = useState<SelectionTarget | null>(null);

  useEffect(() => {
    if (!enabled) {
      setStickers([]);
      setIsOpen(false);
      return;
    }

    let disposable: IDisposable | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let attached = false;

    const tryAttach = (): boolean => {
      if (attached) return true;
      const store = xtermRef.current?.termStickers;
      if (!store) return false;

      attached = true;
      setStickers(store.getStickers());
      disposable = store.onStickersChanged(next => setStickers(next));
      return true;
    };

    if (!tryAttach()) {
      pollTimer = setInterval(() => {
        if (tryAttach() && pollTimer !== null) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
      }, 150);
    }

    return () => {
      if (pollTimer !== null) clearInterval(pollTimer);
      disposable?.dispose();
    };
  }, [enabled, xtermRef]);

  useEffect(() => {
    if (!isOpen) {
      setSelectionTarget(null);
      return;
    }

    const store = xtermRef.current?.termStickers;
    if (store) {
      setStickers(store.getStickers());
    }

    const term = xtermRef.current?.terminal;
    if (!term) return;

    const syncSelection = () => {
      if (!term.hasSelection()) {
        setSelectionTarget(null);
        return;
      }
      const pos = term.getSelectionPosition();
      const text = term.getSelection().trim();
      if (!pos || !text) {
        setSelectionTarget(null);
        return;
      }
      const isForward = pos.start.y <= pos.end.y;
      setSelectionTarget({
        line: isForward ? pos.start.y : pos.end.y,
        col: isForward ? pos.start.x : pos.end.x,
        text,
      });
    };

    syncSelection();
    const disposable = term.onSelectionChange(syncSelection);
    return () => disposable.dispose();
  }, [isOpen, xtermRef]);

  const handlePin = useCallback(() => {
    const store = xtermRef.current?.termStickers;
    if (!store) return;

    const fallbackLabel = selectionTarget ? selectionTarget.text.slice(0, 40) : stickerType === 'timer' ? 'Timer' : '';
    const added = store.addSticker({
      type: stickerType,
      label: label.trim() || fallbackLabel,
      tone,
      targetLine: selectionTarget?.line,
      col: selectionTarget?.col,
      anchorText: selectionTarget?.text,
    });

    if (added) {
      setLabel('');
      if (selectionTarget) {
        xtermRef.current?.clearSelection();
        setSelectionTarget(null);
      }
      xtermRef.current?.terminal?.focus();
    }
  }, [xtermRef, stickerType, label, tone, selectionTarget]);

  if (!enabled) return null;

  const tooltipText = t('terminal.stickers.tooltip', 'Pin sticker to terminal');
  const titleText = t('terminal.stickers.title', 'Terminal Stickers');

  return (
    <Popover isOpen={isOpen} onOpenChange={setIsOpen}>
      <LynxTooltip content={tooltipText}>
        <Button
          size="sm"
          variant="ghost"
          aria-label={tooltipText}
          isIconOnly={stickers.length === 0}
          className="h-7 gap-1 px-1.5 text-muted hover:text-foreground">
          <StickerSquareIcon className="size-4" />
          {stickers.length > 0 && (
            <Chip size="sm" variant="soft" color="accent" className="h-4 min-w-4 px-1 text-[10px]">
              {stickers.length}
            </Chip>
          )}
        </Button>
      </LynxTooltip>

      <Popover.Content className="w-76 p-3">
        <Popover.Dialog>
          <div className="flex items-center justify-between gap-2">
            <Popover.Heading className="text-sm font-semibold">{titleText}</Popover.Heading>
            {stickers.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                onPress={() => xtermRef.current?.termStickers?.clear()}
                className="h-6 px-2 text-xs text-muted hover:text-danger">
                {t('terminal.stickers.clearAll', 'Clear All')}
              </Button>
            )}
          </div>

          <div className="mt-2.5 flex flex-col gap-2">
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                className="h-7 flex-1 gap-1 text-xs"
                onPress={() => setStickerType('note')}
                variant={stickerType === 'note' ? 'secondary' : 'ghost'}>
                <PinIcon className="size-3.5" />
                {t('terminal.stickers.typeNote', 'Note')}
              </Button>
              <Button
                size="sm"
                className="h-7 flex-1 gap-1 text-xs"
                onPress={() => setStickerType('badge')}
                variant={stickerType === 'badge' ? 'secondary' : 'ghost'}>
                <BookmarkIcon className="size-3.5" />
                {t('terminal.stickers.typeBadge', 'Badge')}
              </Button>
              <Button
                size="sm"
                className="h-7 flex-1 gap-1 text-xs"
                onPress={() => setStickerType('timer')}
                variant={stickerType === 'timer' ? 'secondary' : 'ghost'}>
                <StopwatchIcon className="size-3.5" />
                {t('terminal.stickers.typeTimer', 'Timer')}
              </Button>
            </div>

            {selectionTarget && (
              <div className="flex items-center justify-between gap-1.5 rounded-lg bg-accent-soft px-2 py-1 text-xs">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="shrink-0 font-JetBrainsMono font-semibold text-accent">
                    {t('terminal.stickers.selectionTarget', 'L{line}', {line: String(selectionTarget.line + 1)})}
                  </span>
                  <span className="truncate font-JetBrainsMono text-foreground/80">{selectionTarget.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectionTarget(null)}
                  className="shrink-0 cursor-pointer text-muted hover:text-foreground"
                  title={t('terminal.stickers.clearSelectionTarget', 'Pin at cursor instead')}
                  aria-label={t('terminal.stickers.clearSelectionTarget', 'Pin at cursor instead')}>
                  <CloseCircleIcon className="size-3.5" />
                </button>
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <Input
                onKeyDown={e => {
                  if (e.key === 'Enter') handlePin();
                }}
                value={label}
                variant="secondary"
                className="h-7 min-w-0 flex-1 text-xs"
                onChange={e => setLabel(e.target.value)}
                aria-label={t('terminal.stickers.placeholder', 'Sticker label...')}
                placeholder={t('terminal.stickers.placeholder', 'Sticker label...')}
              />
              <Button
                size="sm"
                variant="primary"
                onPress={handlePin}
                isDisabled={stickerType !== 'timer' && !label.trim() && !selectionTarget}>
                {stickerType === 'timer'
                  ? t('terminal.stickers.startTimer', 'Pin Timer')
                  : selectionTarget
                    ? t('terminal.stickers.pinToSelection', 'Pin to Selection')
                    : t('terminal.stickers.pinAtCursor', 'Pin at Cursor')}
              </Button>
            </div>

            <div className="flex items-center gap-1.5">
              {TONES.map(item => (
                <button
                  className={
                    'flex size-5 cursor-pointer items-center justify-center rounded-full border transition-transform ' +
                    (tone === item.value
                      ? 'scale-110 border-foreground'
                      : 'border-transparent opacity-70 hover:opacity-100')
                  }
                  type="button"
                  key={item.value}
                  aria-label={item.value}
                  onClick={() => setTone(item.value)}>
                  <span className={`size-3 rounded-full ${item.dotClass}`} />
                </button>
              ))}
            </div>
          </div>

          <Separator className="my-2.5" />

          {stickers.length === 0 ? (
            <p className="py-1 text-center text-xs text-muted">
              {t('terminal.stickers.empty', 'No stickers pinned yet.')}
            </p>
          ) : (
            <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">
              {stickers.map(sticker => {
                const lineNum = sticker.marker.line + 1;
                const jumpLabel = t('terminal.stickers.jumpToLine', 'Jump to line {line}', {line: String(lineNum)});
                const itemTitle = sticker.anchorText ? `${jumpLabel} — "${sticker.anchorText}"` : jumpLabel;
                return (
                  <div
                    className={
                      'flex items-center justify-between gap-2 rounded-lg bg-surface-secondary px-2 py-1 text-xs'
                    }
                    key={sticker.id}>
                    <button
                      type="button"
                      title={itemTitle}
                      onClick={() => xtermRef.current?.termStickers?.scrollToSticker(sticker.id)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left hover:text-accent">
                      <span className="truncate font-medium">{sticker.label}</span>
                      <span className="shrink-0 font-JetBrainsMono text-[11px] text-muted">L{lineNum}</span>
                    </button>
                    <button
                      type="button"
                      aria-label={t('terminal.stickers.remove', 'Remove sticker')}
                      className="shrink-0 cursor-pointer text-muted hover:text-danger"
                      onClick={() => xtermRef.current?.termStickers?.removeSticker(sticker.id)}>
                      <CloseCircleIcon className="size-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  );
}
