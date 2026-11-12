const DEFAULT_LOW_WATERMARK = 5;
const DEFAULT_HIGH_WATERMARK = 10;
const DEFAULT_BYTES_THRESHOLD = 1024 * 128;

export type XTermWriteFn = (data: string, callback?: () => void) => void;

export interface FlowControlOptions {
  enabled?: boolean;
  lowWatermark?: number;
  highWatermark?: number;
  bytesThreshold?: number;
}

/**
 * Throttles xterm.js writes using high/low watermarks to prevent saturating
 * the renderer UI thread during large burst outputs without dropping data.
 */
export class FlowControl {
  private blocked = false;
  private pendingCallbacks = 0;
  private bytesWritten = 0;
  private queue: string[] = [];
  private disposed = false;
  private enabled: boolean;
  private readonly writeFn: XTermWriteFn;
  private readonly lowWatermark: number;
  private readonly highWatermark: number;
  private readonly bytesThreshold: number;

  constructor(writeFn: XTermWriteFn, options: FlowControlOptions = {}) {
    this.writeFn = writeFn;
    this.enabled = options.enabled ?? true;
    this.lowWatermark = options.lowWatermark ?? DEFAULT_LOW_WATERMARK;
    this.highWatermark = options.highWatermark ?? DEFAULT_HIGH_WATERMARK;
    this.bytesThreshold = options.bytesThreshold ?? DEFAULT_BYTES_THRESHOLD;
  }

  public write(data: string): void {
    if (this.disposed) return;

    if (!this.enabled) {
      if (this.queue.length > 0) {
        this.flushUnthrottled();
      }
      this.writeFn(data);
      return;
    }

    if (this.blocked) {
      this.queue.push(data);
      return;
    }

    this.writeChunk(data);
  }

  public setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;

    if (!enabled) {
      this.flushUnthrottled();
    }
  }

  public reset(): void {
    this.blocked = false;
    this.pendingCallbacks = 0;
    this.bytesWritten = 0;
    this.queue = [];
  }

  public dispose(): void {
    this.disposed = true;
    this.reset();
  }

  public isBlocked(): boolean {
    return this.blocked;
  }

  private writeChunk(data: string): void {
    this.bytesWritten += data.length;
    if (this.bytesWritten > this.bytesThreshold) {
      this.pendingCallbacks++;
      this.bytesWritten = 0;
      if (!this.blocked && this.pendingCallbacks > this.highWatermark) {
        this.blocked = true;
      }
      this.writeFn(data, () => {
        if (this.disposed) return;
        this.pendingCallbacks = Math.max(0, this.pendingCallbacks - 1);
        if (this.blocked && this.pendingCallbacks < this.lowWatermark) {
          this.blocked = false;
          this.flush();
        }
      });
    } else {
      this.writeFn(data);
    }
  }

  private flush(): void {
    while (!this.blocked && this.queue.length > 0 && !this.disposed) {
      const next = this.queue.shift();
      if (next !== undefined) {
        this.writeChunk(next);
      }
    }
  }

  private flushUnthrottled(): void {
    const pending = this.queue;
    this.reset();
    for (const chunk of pending) {
      if (this.disposed) return;
      this.writeFn(chunk);
    }
  }
}
