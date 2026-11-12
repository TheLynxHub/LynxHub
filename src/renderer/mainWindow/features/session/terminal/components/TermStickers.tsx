import {useTranslation} from '@lynx_shared/localization';
import {BookmarkIcon, CloseCircleIcon, PinIcon, StopwatchIcon} from '@solar-icons/react/bold-duotone';
import {IDisposable, Terminal} from '@xterm/xterm';
import {memo, RefObject, useEffect, useState} from 'react';

import TermStickersStore, {TerminalSticker, TerminalStickerTone} from '../stickers/TermStickersStore';

type TermStickersProps = {
  terminal: Terminal | null;
  containerRef: RefObject<HTMLDivElement | null>;
  store?: TermStickersStore;
  enabled: boolean;
};

interface TermDimensions {
  charWidth: number;
  charHeight: number;
  cols: number;
  rows: number;
  viewportY: number;
  isAlternateBuffer: boolean;
}

type XTermCoreDimensions = {
  _core?: {
    _renderService?: {
      dimensions?: {
        css?: {
          cell?: {width: number; height: number};
        };
      };
    };
  };
};

function readTerminalDimensions(term: Terminal, container: HTMLDivElement | null): TermDimensions {
  const coreCell = (term as unknown as XTermCoreDimensions)._core?._renderService?.dimensions?.css?.cell;
  let charWidth = coreCell?.width ?? 0;
  let charHeight = coreCell?.height ?? 0;

  if ((!charWidth || !charHeight) && container) {
    const screen = container.querySelector('.xterm-screen') as HTMLElement | null;
    const width = screen?.clientWidth || container.clientWidth;
    const height = screen?.clientHeight || container.clientHeight;
    if (width > 0 && term.cols > 0) charWidth = width / term.cols;
    if (height > 0 && term.rows > 0) charHeight = height / term.rows;
  }

  return {
    charWidth,
    charHeight,
    cols: term.cols,
    rows: term.rows,
    viewportY: term.buffer.active.viewportY,
    isAlternateBuffer: term.buffer.active.type === 'alternate',
  };
}

function getToneClasses(tone: TerminalStickerTone): string {
  switch (tone) {
    case 'accent':
      return 'border-accent/40 bg-accent/15 text-accent';
    case 'success':
      return 'border-success/40 bg-success/15 text-success';
    case 'warning':
      return 'border-warning/40 bg-warning/15 text-warning';
    case 'danger':
      return 'border-danger/40 bg-danger/15 text-danger';
    default:
      return 'border-border bg-surface/90 text-foreground';
  }
}

function formatTimerElapsed(createdAt: number, stoppedAt?: number): string {
  const ms = Math.max(0, (stoppedAt ?? Date.now()) - createdAt);
  const totalSeconds = Math.floor(ms / 1000);
  if (totalSeconds < 60) {
    return `${(ms / 1000).toFixed(1)}s`;
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
}

const StickerBadgeItem = memo(
  ({
    sticker,
    onRemove,
    onToggleTimer,
  }: {
    sticker: TerminalSticker;
    onRemove: (id: string) => void;
    onToggleTimer: (id: string) => void;
  }) => {
    const {t} = useTranslation();
    const [, setTick] = useState(0);

    useEffect(() => {
      if (sticker.type !== 'timer' || sticker.stoppedAt !== undefined) return;
      const interval = setInterval(() => setTick(prev => prev + 1), 500);
      return () => clearInterval(interval);
    }, [sticker.type, sticker.stoppedAt]);

    const removeLabel = t('terminal.stickers.remove', 'Remove sticker');
    const toggleTimerLabel = t('terminal.stickers.toggleTimer', 'Toggle timer');
    const toneClass = getToneClasses(sticker.tone);
    const badgeTitle = sticker.anchorText ? `${sticker.label} — "${sticker.anchorText}"` : sticker.label;

    const renderIcon = () => {
      if (sticker.type === 'timer') return <StopwatchIcon className="size-3 shrink-0" />;
      if (sticker.type === 'badge') return <BookmarkIcon className="size-3 shrink-0" />;
      return <PinIcon className="size-3 shrink-0" />;
    };

    return (
      <div
        className={
          'pointer-events-auto flex max-w-60 items-center gap-1 rounded-md border px-1.5 py-0 ' +
          `font-JetBrainsMono text-[11px] leading-tight shadow-sm backdrop-blur-md transition-opacity ${toneClass}`
        }
        title={badgeTitle}>
        {renderIcon()}
        {sticker.type === 'timer' ? (
          <button
            type="button"
            title={toggleTimerLabel}
            aria-label={toggleTimerLabel}
            onClick={() => onToggleTimer(sticker.id)}
            className="flex cursor-pointer items-center gap-1 truncate font-medium">
            {sticker.label && <span className="truncate">{sticker.label}</span>}
            <span className="tabular-nums opacity-90">{formatTimerElapsed(sticker.createdAt, sticker.stoppedAt)}</span>
          </button>
        ) : (
          <span className="truncate font-medium">{sticker.label}</span>
        )}
        <button
          type="button"
          title={removeLabel}
          aria-label={removeLabel}
          onClick={() => onRemove(sticker.id)}
          className="ml-0.5 shrink-0 cursor-pointer opacity-60 transition-opacity hover:opacity-100">
          <CloseCircleIcon className="size-3" />
        </button>
      </div>
    );
  },
);

StickerBadgeItem.displayName = 'StickerBadgeItem';

/**
 * Overlay that anchors floating badges, timers, and pinned notes to exact row/col coordinates
 * in the xterm.js viewport so they pan smoothly with terminal buffer scrolling.
 */
const TermStickers = memo(({terminal, containerRef, store, enabled}: TermStickersProps) => {
  const [stickers, setStickers] = useState<TerminalSticker[]>([]);
  const [dims, setDims] = useState<TermDimensions>({
    charWidth: 0,
    charHeight: 0,
    cols: 80,
    rows: 24,
    viewportY: 0,
    isAlternateBuffer: false,
  });

  useEffect(() => {
    if (!enabled || !terminal || !store) {
      setStickers([]);
      return;
    }

    setStickers(store.getStickers());
    const syncDimensions = () => {
      setDims(readTerminalDimensions(terminal, containerRef.current));
    };

    syncDimensions();

    const disposables: IDisposable[] = [
      store.onStickersChanged(next => setStickers(next)),
      terminal.onScroll(syncDimensions),
      terminal.onResize(syncDimensions),
      terminal.onWriteParsed(syncDimensions),
      terminal.buffer.onBufferChange(syncDimensions),
    ];

    let resizeObserver: ResizeObserver | null = null;
    if (containerRef.current && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(syncDimensions);
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      resizeObserver?.disconnect();
      for (const d of disposables) {
        d.dispose();
      }
    };
  }, [enabled, terminal, containerRef, store]);

  if (!enabled || !store || dims.isAlternateBuffer || dims.charWidth <= 0 || dims.charHeight <= 0) {
    return null;
  }

  const visibleStickers = stickers.filter(sticker => {
    if (sticker.marker.isDisposed) return false;
    const visibleRow = sticker.marker.line - dims.viewportY;
    return visibleRow >= -1 && visibleRow <= dims.rows;
  });

  if (visibleStickers.length === 0) return null;

  const rowGroups = new Map<number, TerminalSticker[]>();
  for (const sticker of visibleStickers) {
    const line = sticker.marker.line;
    const group = rowGroups.get(line);
    if (group) {
      group.push(sticker);
    } else {
      rowGroups.set(line, [sticker]);
    }
  }

  const rowHeight = Math.max(16, Math.round(dims.charHeight));

  return (
    <div dir="ltr" className="pointer-events-none absolute inset-0 z-10 overflow-hidden select-none">
      {Array.from(rowGroups.entries()).map(([line, rowStickers]) => {
        const top = Math.round((line - dims.viewportY) * dims.charHeight);
        return (
          <div
            key={line}
            style={{top: `${top}px`, height: `${rowHeight}px`}}
            className="pointer-events-none absolute right-[18px] flex items-center justify-end gap-1">
            {rowStickers.map(sticker => (
              <StickerBadgeItem
                key={sticker.id}
                sticker={sticker}
                onRemove={id => store.removeSticker(id)}
                onToggleTimer={id => store.toggleTimer(id)}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
});

TermStickers.displayName = 'TermStickers';

export default TermStickers;
