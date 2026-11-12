import {IDisposable, ITerminalAddon, Terminal} from '@xterm/xterm';

/**
 * xterm.js addon that renders buffer line numbers in a left gutter container.
 * Uses pooled DOM rows and requestAnimationFrame batching to stay aligned with terminal rows.
 */
export class LineNumbersAddon implements ITerminalAddon {
  private terminal?: Terminal;
  private container: HTMLElement | null;
  private enabled: boolean;
  private disposables: IDisposable[] = [];
  private resizeObserver: ResizeObserver | null = null;
  private rowElements: HTMLDivElement[] = [];
  private rafId: number | null = null;
  private lastRowHeight = 0;
  private lastDigits = 0;
  private lastTopOffset = -1;
  private lastFontSize = 0;
  private lastViewportRowHeight = 0;

  constructor(container: HTMLElement | null, enabled = true) {
    this.container = container;
    this.enabled = enabled;
  }

  public activate(terminal: Terminal): void {
    this.terminal = terminal;
    if (this.enabled) {
      this.attachListeners();
      this.scheduleRender();
    }
  }

  public setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;

    if (!enabled) {
      this.detachListeners();
      this.cancelPendingFrame();
      this.clearDom();
      return;
    }

    if (this.terminal) {
      this.attachListeners();
      this.scheduleRender();
    }
  }

  public refresh(): void {
    if (!this.enabled || !this.terminal) return;
    this.scheduleRender();
  }

  public dispose(): void {
    this.detachListeners();
    this.cancelPendingFrame();
    this.clearDom();
    this.terminal = undefined;
    this.container = null;
  }

  private attachListeners(): void {
    this.detachListeners();
    if (!this.terminal) return;

    const trigger = () => this.scheduleRender();

    this.disposables.push(
      this.terminal.onScroll(trigger),
      this.terminal.onRender(trigger),
      this.terminal.onResize(trigger),
      this.terminal.onCursorMove(trigger),
      this.terminal.buffer.onBufferChange(trigger),
    );

    const observeTarget = this.terminal.element?.querySelector<HTMLElement>('.xterm-screen') || this.terminal.element;
    if (observeTarget && typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(trigger);
      this.resizeObserver.observe(observeTarget);
    }
  }

  private detachListeners(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables = [];

    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
  }

  private cancelPendingFrame(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private clearDom(): void {
    if (this.container) {
      this.container.replaceChildren();
      this.container.style.width = '';
      this.container.style.paddingTop = '';
    }
    this.rowElements = [];
    this.lastDigits = 0;
    this.lastTopOffset = -1;
    this.lastFontSize = 0;
    this.lastViewportRowHeight = 0;
  }

  private scheduleRender(): void {
    if (!this.enabled || !this.terminal || !this.container || this.rafId !== null) return;

    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      this.render();
    });
  }

  private render(): void {
    if (!this.enabled || !this.terminal || !this.container) return;

    const rows = this.terminal.rows;
    if (rows <= 0) return;

    const screenEl = this.terminal.element?.querySelector<HTMLElement>('.xterm-screen');
    const screenRect = screenEl?.getBoundingClientRect();
    const termRect = this.terminal.element?.getBoundingClientRect();
    const measuredRowHeight = screenRect && screenRect.height > 0 ? screenRect.height / rows : 0;
    if (measuredRowHeight > 0) {
      this.lastRowHeight = measuredRowHeight;
    }

    const fontSize = this.terminal.options.fontSize ?? 14;
    const rowHeight = this.lastRowHeight > 0 ? this.lastRowHeight : Math.round(fontSize * 1.2);

    if (screenRect && termRect && screenRect.height > 0) {
      const topOffset = Math.max(0, Math.round((screenRect.top - termRect.top) * 100) / 100);
      if (topOffset !== this.lastTopOffset) {
        this.lastTopOffset = topOffset;
        this.container.style.paddingTop = topOffset > 0 ? `${topOffset}px` : '0px';
      }
    }

    if (rowHeight !== this.lastViewportRowHeight) {
      this.lastViewportRowHeight = rowHeight;
      this.container.style.setProperty('--lynx-ln-row-height', `${rowHeight}px`);
    }

    const lineNumberFontSize = Math.max(10, Math.round(fontSize * 0.8));
    if (lineNumberFontSize !== this.lastFontSize) {
      this.lastFontSize = lineNumberFontSize;
      this.container.style.setProperty('--lynx-ln-font-size', `${lineNumberFontSize}px`);
    }

    const buffer = this.terminal.buffer.active;
    const viewportY = buffer.viewportY;
    const totalLines = buffer.length;
    const activeLine = buffer.baseY + buffer.cursorY;
    const digits = Math.max(2, String(Math.max(1, totalLines)).length);

    if (digits !== this.lastDigits) {
      this.lastDigits = digits;
      this.container.style.width = `calc(${digits}ch + 17px)`;
    }

    while (this.rowElements.length < rows) {
      const rowEl = document.createElement('div');
      rowEl.className = 'lynx-terminal-line-number';
      this.container.appendChild(rowEl);
      this.rowElements.push(rowEl);
    }

    while (this.rowElements.length > rows) {
      const removed = this.rowElements.pop();
      removed?.remove();
    }

    for (let r = 0; r < rows; r++) {
      const rowEl = this.rowElements[r];
      const lineIndex = viewportY + r;
      const label = lineIndex < totalLines ? String(lineIndex + 1) : '';
      const isActive = lineIndex === activeLine && lineIndex < totalLines;

      if (rowEl.dataset.line !== label) {
        rowEl.dataset.line = label;
        rowEl.textContent = label;
      }

      if ((rowEl.dataset.active === '1') !== isActive) {
        rowEl.dataset.active = isActive ? '1' : '0';
        rowEl.classList.toggle('is-active', isActive);
      }
    }
  }
}

export default LineNumbersAddon;
