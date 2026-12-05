import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tonePcm, pcm16ToBase64 } from '../audio/pcm';
import {
  LiveSession,
  resetWebSearchAvailability,
  type AudioOutput,
} from './client';
import type {
  LiveClientMessage,
  LiveServerMessage,
} from './protocol';
import type {
  LiveTransport,
  LiveTransportHandlers,
  TransportCloseInfo,
} from './transport';

class FakeTransport implements LiveTransport {
  readonly sent: LiveClientMessage[] = [];
  private open = false;

  constructor(private readonly handlers: LiveTransportHandlers) {}

  get isOpen(): boolean {
    return this.open;
  }

  async connect(): Promise<void> {
    this.open = true;
  }

  send(message: LiveClientMessage): void {
    this.sent.push(message);
  }

  close(): void {
    this.open = false;
  }

  emit(message: LiveServerMessage): void {
    this.handlers.onMessage(message);
  }

  emitClose(info: TransportCloseInfo): void {
    this.open = false;
    this.handlers.onClose(info);
  }
}

class FakePlayer implements AudioOutput {
  readonly chunks: Int16Array[] = [];
  flushCount = 0;
  disposed = false;
  playing = false;
  idle: (() => void) | null = null;

  get isPlaying(): boolean {
    return this.playing;
  }

  async ensure(): Promise<void> {}

  async enqueue(pcm: Int16Array): Promise<void> {
    this.chunks.push(pcm);
    this.playing = true;
  }

  flush(): void {
    this.flushCount += 1;
    this.playing = false;
  }

  setOnIdle(callback: (() => void) | null): void {
    this.idle = callback;
  }

  async dispose(): Promise<void> {
    this.disposed = true;
  }

  drain(): void {
    this.playing = false;
    this.idle?.();
  }
}

function createHarness() {
  const states: string[] = [];
  const reactions: unknown[] = [];
  const sourceSets: unknown[] = [];
  const errors: string[] = [];
  const notices: string[] = [];
  const transports: FakeTransport[] = [];
  const player = new FakePlayer();

  const session = new LiveSession({
    getToken: async () => 'token-123',
    useMicrophone: false,
    greeting: true,
    player,
    events: {
      onState: (state) => states.push(state),
      onReaction: (signal) => reactions.push(signal),
      onSources: (sources) => sourceSets.push(sources),
      onError: (message) => errors.push(message),
      onNotice: (message) => notices.push(message),
    },
    createTransport: (handlers) => {
      const transport = new FakeTransport(handlers);
      transports.push(transport);
      return transport;
    },
  });

  return {
    session,
    player,
    states,
    reactions,
    sourceSets,
    errors,
    notices,
    transports,
    getTransport: () => {
      const transport = transports.at(-1);
      if (!transport) throw new Error('Transport not created');
      return transport;
    },
  };
}

describe('LiveSession', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetWebSearchAvailability();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('connects, sends setup, and greets once ready', async () => {
    const harness = createHarness();
    await harness.session.start();
    const transport = harness.getTransport();

    expect(transport.sent[0]).toMatchObject({
      setup: { model: 'models/gemini-3.8-live' },
    });

    transport.emit({ setupComplete: {} });
    expect(harness.states.at(-1)).toBe('listening');
    expect(
      transport.sent.some(
        (message) =>
          'clientContent' in message &&
          message.clientContent.turns[0].parts[0].text.includes('Greet'),
      ),
    ).toBe(true);
  });

  it('sends camera frames as realtime media only after setup', async () => {
    const harness = createHarness();
    await harness.session.start();
    const transport = harness.getTransport();

    harness.session.sendVideoFrame('frame-before-setup');
    expect(
      transport.sent.some(
        (message) =>
          'realtimeInput' in message &&
          'mediaChunks' in message.realtimeInput,
      ),
    ).toBe(false);

    transport.emit({ setupComplete: {} });
    harness.session.sendVideoFrame('frame-data');

    expect(transport.sent.at(-1)).toEqual({
      realtimeInput: {
        mediaChunks: [{ mimeType: 'image/jpeg', data: 'frame-data' }],
      },
    });
  });

  it('reconnects without web search when the plan rejects grounding', async () => {
    const harness = createHarness();
    await harness.session.start();
    const first = harness.getTransport();
    const firstSetup = first.sent[0] as unknown as {
      setup: { tools: unknown[] };
    };
    expect(firstSetup.setup.tools).toHaveLength(2);

    first.emitClose({
      code: 1011,
      reason: 'You exceeded your current quota, please check your plan',
      clean: true,
    });
    await vi.advanceTimersByTimeAsync(0);

    expect(harness.notices).toHaveLength(1);
    expect(harness.transports).toHaveLength(2);
    const second = harness.getTransport();
    const secondSetup = second.sent[0] as unknown as {
      setup: { tools: unknown[] };
    };
    expect(secondSetup.setup.tools).toHaveLength(1);
    expect(secondSetup.setup.tools[0]).toHaveProperty('functionDeclarations');

    second.emit({ setupComplete: {} });
    expect(harness.states.at(-1)).toBe('listening');
  });

  it('plays audio, flushes on interruption, and recovers to listening', async () => {
    const harness = createHarness();
    await harness.session.start();
    const transport = harness.getTransport();
    transport.emit({ setupComplete: {} });

    const chunk = tonePcm(0.1, 440);
    transport.emit({
      serverContent: {
        modelTurn: {
          parts: [
            {
              inlineData: {
                mimeType: 'audio/pcm;rate=24000',
                data: pcm16ToBase64(new Uint8Array(chunk).buffer),
              },
            },
          ],
        },
      },
    });
    await Promise.resolve();

    expect(harness.player.chunks).toHaveLength(1);
    expect(harness.states.at(-1)).toBe('speaking');

    transport.emit({ serverContent: { interrupted: true } });
    expect(harness.player.flushCount).toBe(1);
    expect(harness.states.at(-1)).toBe('interrupted');

    await vi.advanceTimersByTimeAsync(700);
    expect(harness.states.at(-1)).toBe('listening');
  });

  it('handles reactions and acknowledges tools silently', async () => {
    const harness = createHarness();
    await harness.session.start();
    const transport = harness.getTransport();
    transport.emit({ setupComplete: {} });

    transport.emit({
      toolCall: {
        functionCalls: [
          {
            id: 'call-1',
            name: 'hop_signal',
            args: { emoji: 'fire', mood: 'amused', activity: 'speaking' },
          },
        ],
      },
    });

    expect(harness.reactions).toEqual([
      { emoji: 'fire', mood: 'amused', activity: 'speaking' },
    ]);
    expect(transport.sent.at(-1)).toMatchObject({
      toolResponse: {
        functionResponses: [
          {
            id: 'call-1',
            name: 'hop_signal',
            response: { result: 'ok', scheduling: 'SILENT' },
          },
        ],
      },
    });
  });

  it('returns to listening after turn completion and playback drain', async () => {
    const harness = createHarness();
    await harness.session.start();
    const transport = harness.getTransport();
    transport.emit({ setupComplete: {} });

    transport.emit({
      serverContent: {
        modelTurn: {
          parts: [
            {
              inlineData: {
                data: pcm16ToBase64(new Uint8Array(tonePcm(0.1, 300)).buffer),
              },
            },
          ],
        },
      },
    });
    await Promise.resolve();

    transport.emit({ serverContent: { turnComplete: true } });
    expect(harness.states.at(-1)).toBe('speaking');

    harness.player.drain();
    expect(harness.states.at(-1)).toBe('listening');
  });

  it('reports grounded sources', async () => {
    const harness = createHarness();
    await harness.session.start();
    const transport = harness.getTransport();
    transport.emit({ setupComplete: {} });

    transport.emit({
      serverContent: {
        groundingMetadata: {
          groundingChunks: [
            { web: { uri: 'https://example.com', title: 'Example' } },
          ],
        },
      },
    });

    expect(harness.sourceSets).toEqual([
      [{ url: 'https://example.com', title: 'Example' }],
    ]);
  });

  it('stops cleanly and mutes input', async () => {
    const harness = createHarness();
    await harness.session.start();
    const transport = harness.getTransport();
    transport.emit({ setupComplete: {} });

    harness.session.setMuted(true);
    expect(harness.states.at(-1)).toBe('muted');

    await harness.session.stop();
    expect(harness.states.at(-1)).toBe('idle');
    expect(harness.player.disposed).toBe(true);
    expect(harness.player.flushCount).toBeGreaterThan(0);
  });

  it('surfaces a close that happens before setup and releases the session', async () => {
    const harness = createHarness();
    await harness.session.start();

    harness.getTransport().emitClose({
      code: 1008,
      reason: 'invalid key',
      clean: false,
    });

    expect(harness.errors).toEqual(['Gemini closed the session: invalid key']);
    expect(harness.states.at(-1)).toBe('error');
    expect(harness.session.isActive).toBe(false);

    // Teardown releases the mic and audio context asynchronously.
    await vi.advanceTimersByTimeAsync(0);
    expect(harness.player.disposed).toBe(true);
  });

  it('can start again after a failed session', async () => {
    const harness = createHarness();
    await harness.session.start();
    harness.getTransport().emit({ error: { message: 'quota exceeded' } });
    await Promise.resolve();

    expect(harness.errors).toEqual(['quota exceeded']);
    expect(harness.states.at(-1)).toBe('error');

    await harness.session.start();
    harness.getTransport().emit({ setupComplete: {} });

    expect(harness.states.at(-1)).toBe('listening');
  });

  it('reconnects after an unexpected close on a live session', async () => {
    const harness = createHarness();
    await harness.session.start();
    const first = harness.getTransport();
    first.emit({ setupComplete: {} });

    first.emitClose({ code: 1006, reason: 'network', clean: false });
    expect(harness.states.at(-1)).toBe('connecting');

    await vi.advanceTimersByTimeAsync(400);
    const second = harness.getTransport();
    expect(second).not.toBe(first);

    second.emit({ setupComplete: {} });
    expect(harness.states.at(-1)).toBe('listening');
  });
});
