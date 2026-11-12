import {IDisposable, IMarker, Terminal} from '@xterm/xterm';

import {ShellIntegrationEvent} from '../addons/ShellIntegrationAddon';

export type TerminalStickerType = 'note' | 'badge' | 'timer';
export type TerminalStickerTone = 'default' | 'accent' | 'success' | 'warning' | 'danger';

export interface TerminalSticker {
  id: string;
  type: TerminalStickerType;
  label: string;
  tone: TerminalStickerTone;
  marker: IMarker;
  col: number;
  anchorText?: string;
  createdAt: number;
  stoppedAt?: number;
}

export interface AddTerminalStickerOptions {
  type: TerminalStickerType;
  label: string;
  tone?: TerminalStickerTone;
  /** Row offset relative to the current cursor line (defaults to 0). */
  rowOffset?: number;
  /** Absolute 0-based buffer line to anchor to (takes precedence over rowOffset). */
  targetLine?: number;
  /** Column offset in terminal cells (defaults to current cursorX). */
  col?: number;
  /** Selected/highlighted text snippet associated with this sticker. */
  anchorText?: string;
}

let stickerCounter = 0;

/**
 * Manages Terminal Stickers (pinned notes, floating badges, and timers) anchored to xterm buffer markers.
 */
export class TermStickersStore implements IDisposable {
  private terminal?: Terminal;
  private stickers: TerminalSticker[] = [];
  private isDisposed = false;

  private readonly _onStickersChanged = new ShellIntegrationEvent<TerminalSticker[]>();
  public readonly onStickersChanged = this._onStickersChanged.event;

  public setTerminal(terminal: Terminal): void {
    this.terminal = terminal;
  }

  public getStickers(): TerminalSticker[] {
    this.pruneDisposed();
    return [...this.stickers];
  }

  public addSticker(options: AddTerminalStickerOptions): TerminalSticker | null {
    if (!this.terminal || this.isDisposed) return null;

    const anchorText = options.anchorText?.trim() || undefined;
    const label = options.label.trim() || (anchorText ? anchorText.slice(0, 40) : '');
    if (!label && options.type !== 'timer') return null;

    const cursorAbsLine = this.terminal.buffer.active.baseY + this.terminal.buffer.active.cursorY;
    const rowOffset = options.targetLine !== undefined ? options.targetLine - cursorAbsLine : (options.rowOffset ?? 0);
    const marker = this.terminal.registerMarker(rowOffset);
    if (!marker || marker.isDisposed) return null;

    const col = Math.max(0, Math.min(options.col ?? this.terminal.buffer.active.cursorX, this.terminal.cols - 1));
    const id = `sticker_${Date.now()}_${++stickerCounter}`;

    const sticker: TerminalSticker = {
      id,
      type: options.type,
      label: label || 'Timer',
      tone: options.tone ?? 'accent',
      marker,
      col,
      anchorText,
      createdAt: Date.now(),
    };

    marker.onDispose(() => {
      this.removeSticker(id);
    });

    this.stickers.push(sticker);
    this._onStickersChanged.fire(this.getStickers());
    return sticker;
  }

  public removeSticker(id: string): void {
    const index = this.stickers.findIndex(s => s.id === id);
    if (index === -1) return;

    const [removed] = this.stickers.splice(index, 1);
    if (!removed.marker.isDisposed) {
      removed.marker.dispose();
    }
    this._onStickersChanged.fire(this.getStickers());
  }

  public toggleTimer(id: string): void {
    const sticker = this.stickers.find(s => s.id === id && s.type === 'timer');
    if (!sticker) return;

    if (sticker.stoppedAt !== undefined) {
      // Resume: shift createdAt forward by the paused duration
      const pausedDuration = Date.now() - sticker.stoppedAt;
      sticker.createdAt += pausedDuration;
      sticker.stoppedAt = undefined;
    } else {
      sticker.stoppedAt = Date.now();
    }

    this._onStickersChanged.fire(this.getStickers());
  }

  public scrollToSticker(id: string): void {
    if (!this.terminal) return;
    const sticker = this.stickers.find(s => s.id === id);
    if (!sticker || sticker.marker.isDisposed) return;

    const targetLine = Math.max(0, sticker.marker.line - Math.floor(this.terminal.rows / 3));
    this.terminal.scrollToLine(targetLine);
    this.terminal.focus();
  }

  public clear(): void {
    for (const sticker of this.stickers) {
      if (!sticker.marker.isDisposed) {
        sticker.marker.dispose();
      }
    }
    this.stickers = [];
    this._onStickersChanged.fire([]);
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.clear();
    this._onStickersChanged.dispose();
    this.terminal = undefined;
  }

  private pruneDisposed(): void {
    const before = this.stickers.length;
    this.stickers = this.stickers.filter(s => !s.marker.isDisposed && s.marker.line >= 0);
    if (this.stickers.length !== before) {
      this._onStickersChanged.fire([...this.stickers]);
    }
  }
}

export default TermStickersStore;
