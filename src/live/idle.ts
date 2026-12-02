export interface IdleCompanionOptions {
  readonly onNudge: () => void;
  readonly minDelayMs?: number;
  readonly maxDelayMs?: number;
  readonly random?: () => number;
  readonly isVisible?: () => boolean;
  readonly hiddenRetryMs?: number;
}

/**
 * Fires a single gentle nudge after a stretch of silence. The scene restarts it
 * whenever Hop starts or stops speaking, so it never talks over itself.
 */
export class IdleCompanion {
  private readonly onNudge: () => void;
  private readonly minDelayMs: number;
  private readonly maxDelayMs: number;
  private readonly random: () => number;
  private readonly isVisible: () => boolean;
  private readonly hiddenRetryMs: number;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running = false;

  constructor(options: IdleCompanionOptions) {
    this.onNudge = options.onNudge;
    this.minDelayMs = options.minDelayMs ?? 20_000;
    this.maxDelayMs = options.maxDelayMs ?? 35_000;
    this.random = options.random ?? Math.random;
    this.isVisible =
      options.isVisible ??
      (() =>
        typeof document === 'undefined' ||
        document.visibilityState === 'visible');
    this.hiddenRetryMs = options.hiddenRetryMs ?? 5_000;
  }

  get isRunning(): boolean {
    return this.running;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.schedule(this.nextDelay());
  }

  stop(): void {
    this.running = false;
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  private schedule(delay: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      if (!this.running) return;
      if (!this.isVisible()) {
        this.schedule(this.hiddenRetryMs);
        return;
      }
      this.onNudge();
      if (this.running) this.schedule(this.nextDelay());
    }, delay);
  }

  private nextDelay(): number {
    const span = Math.max(0, this.maxDelayMs - this.minDelayMs);
    return this.minDelayMs + this.random() * span;
  }
}
