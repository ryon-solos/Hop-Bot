import { int16ToFloat32 } from './pcm';

const OUTPUT_RATE = 24_000;
const START_BUFFER = 0.06;

/**
 * Schedules Gemini's 24 kHz PCM chunks on the Web Audio clock. The queue can be
 * flushed instantly, which is what makes barge-in feel immediate.
 */
export class PcmPlayer {
  private context: AudioContext | null = null;
  private gain: GainNode | null = null;
  private sources = new Set<AudioBufferSourceNode>();
  private nextStart = 0;
  private idleTimer = 0;
  private ensurePromise: Promise<void> | null = null;
  private onIdle: (() => void) | null = null;

  get isPlaying(): boolean {
    return this.sources.size > 0;
  }

  setOnIdle(callback: (() => void) | null): void {
    this.onIdle = callback;
  }

  async ensure(): Promise<void> {
    if (!this.ensurePromise) {
      this.ensurePromise = this.createContext();
    }
    await this.ensurePromise;
  }

  async enqueue(pcm: Int16Array): Promise<void> {
    if (pcm.length === 0) return;
    await this.ensure();
    const context = this.context;
    const gain = this.gain;
    if (!context || !gain) return;

    window.clearTimeout(this.idleTimer);

    const buffer = context.createBuffer(1, pcm.length, OUTPUT_RATE);
    buffer.copyToChannel(int16ToFloat32(pcm), 0);

    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(gain);

    const now = context.currentTime;
    if (this.nextStart < now + 0.01) {
      this.nextStart = now + START_BUFFER;
    }

    const startAt = this.nextStart;
    this.nextStart += buffer.duration;
    this.sources.add(source);

    source.onended = () => {
      this.sources.delete(source);
      source.disconnect();
      this.scheduleIdle();
    };

    source.start(startAt);
  }

  flush(): void {
    window.clearTimeout(this.idleTimer);
    for (const source of this.sources) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // A source that never started can throw; nothing to stop.
      }
      source.disconnect();
    }
    this.sources.clear();
    this.nextStart = 0;
  }

  async dispose(): Promise<void> {
    this.flush();
    this.onIdle = null;
    const context = this.context;
    this.context = null;
    this.gain = null;
    this.ensurePromise = null;
    if (context && context.state !== 'closed') {
      await context.close().catch(() => undefined);
    }
  }

  private async createContext(): Promise<void> {
    if (!this.context || this.context.state === 'closed') {
      this.context = new AudioContext({ latencyHint: 'interactive' });
      this.gain = this.context.createGain();
      this.gain.gain.value = 1;
      this.gain.connect(this.context.destination);
    }
    if (this.context.state === 'suspended') {
      await this.context.resume();
    }
  }

  private scheduleIdle(): void {
    if (this.sources.size > 0) return;
    window.clearTimeout(this.idleTimer);
    this.idleTimer = window.setTimeout(() => {
      if (this.sources.size === 0) this.onIdle?.();
    }, 80);
  }
}
