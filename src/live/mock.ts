import { pcm16ToBase64, tonePcm } from '../audio/pcm';
import type { LiveClientMessage } from './protocol';
import type {
  LiveTransport,
  LiveTransportHandlers,
} from './transport';

/**
 * A local stand-in for Gemini Live. It lets the whole session, playback,
 * interruption, and reaction pipeline run without an API key. Enabled only in
 * development with ?mock=1.
 */
export class MockLiveTransport implements LiveTransport {
  private timers: number[] = [];
  private open = false;
  private readonly showSources: boolean;
  private handlers: LiveTransportHandlers;

  constructor(handlers: LiveTransportHandlers) {
    this.handlers = handlers;
    this.showSources = new URLSearchParams(window.location.search).has(
      'sources',
    );
  }

  get isOpen(): boolean {
    return this.open;
  }

  async connect(): Promise<void> {
    this.open = true;
    this.later(() => this.handlers.onMessage({ setupComplete: {} }), 180);
  }

  send(message: LiveClientMessage): void {
    if (!this.open) return;

    if ('clientContent' in message) {
      this.respond();
    }
  }

  close(): void {
    this.open = false;
    for (const timer of this.timers) window.clearTimeout(timer);
    this.timers = [];
    this.handlers.onClose({ code: 1000, reason: 'mock closed', clean: true });
  }

  private respond(): void {
    this.later(() => {
      this.handlers.onMessage({
        toolCall: {
          functionCalls: [
            {
              id: 'mock-signal',
              name: 'hop_signal',
              args: { emoji: 'sparkle', mood: 'warm', activity: 'speaking' },
            },
          ],
        },
      });
    }, 220);

    const pcm = tonePcm(1.2, 392);
    const chunkSize = 2400;

    for (let offset = 0, part = 0; offset < pcm.length; offset += chunkSize, part += 1) {
      const chunk = pcm.subarray(offset, Math.min(offset + chunkSize, pcm.length));
      this.later(() => {
        this.handlers.onMessage({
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
      }, 420 + part * 100);
    }

    this.later(() => {
      this.handlers.onMessage({
        serverContent: { inputTranscription: { text: 'Hey Hop, are you there?' } },
      });
    }, 720);

    this.later(() => {
      this.handlers.onMessage({
        serverContent: {
          outputTranscription: { text: 'I am. Good to hear you.' },
        },
      });
    }, 780);

    if (this.showSources) {
      this.later(() => {
        this.handlers.onMessage({
          serverContent: {
            groundingMetadata: {
              groundingChunks: [
                {
                  web: {
                    uri: 'https://www.bbc.com/news',
                    title: 'BBC News — breaking news, analysis and features',
                  },
                },
                {
                  web: {
                    uri: 'https://www.nasa.gov/',
                    title: 'NASA',
                  },
                },
              ],
            },
          },
        });
      }, 800);
    }

    this.later(() => {
      this.handlers.onMessage({
        serverContent: { turnComplete: true },
      });
    }, 420 + Math.ceil(pcm.length / chunkSize) * 100);
  }

  private later(callback: () => void, delay: number): void {
    const timer = window.setTimeout(() => {
      this.timers = this.timers.filter((entry) => entry !== timer);
      if (this.open) callback();
    }, delay);
    this.timers.push(timer);
  }
}
