import type { LiveClientMessage, LiveServerMessage } from './protocol';

export interface TransportCloseInfo {
  readonly code: number;
  readonly reason: string;
  readonly clean: boolean;
}

export interface LiveTransportHandlers {
  readonly onMessage: (message: LiveServerMessage) => void;
  readonly onClose: (info: TransportCloseInfo) => void;
  readonly onError: (error: Error) => void;
}

export interface LiveTransport {
  connect(url: string): Promise<void>;
  send(message: LiveClientMessage): void;
  close(): void;
  readonly isOpen: boolean;
}

export const LIVE_WEBSOCKET_BASE =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';

export function liveSocketUrl(token: string): string {
  return `${LIVE_WEBSOCKET_BASE}?access_token=${encodeURIComponent(token)}`;
}

export class WebSocketLiveTransport implements LiveTransport {
  private socket: WebSocket | null = null;
  private queue: Promise<void> = Promise.resolve();
  private closed = false;

  constructor(private readonly handlers: LiveTransportHandlers) {}

  get isOpen(): boolean {
    return this.socket?.readyState === WebSocket.OPEN;
  }

  connect(url: string): Promise<void> {
    this.closed = false;

    return new Promise((resolve, reject) => {
      let settled = false;
      const socket = new WebSocket(url);
      this.socket = socket;
      socket.binaryType = 'arraybuffer';

      const timeout = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        socket.close();
        reject(new Error('Timed out connecting to Gemini Live.'));
      }, 15_000);

      const settle = (error?: Error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        if (error) reject(error);
        else resolve();
      };

      socket.onopen = () => settle();

      socket.onerror = () => {
        const error = new Error('Gemini Live WebSocket error.');
        this.handlers.onError(error);
        settle(error);
      };

      socket.onmessage = (event) => {
        this.queue = this.queue
          .then(async () => {
            const text = await frameText(event.data);
            if (!text) return;
            const message = JSON.parse(text) as LiveServerMessage;
            this.handlers.onMessage(message);
          })
          .catch((error: unknown) => {
            const normalized =
              error instanceof Error ? error : new Error(String(error));
            this.handlers.onError(normalized);
          });
      };

      socket.onclose = (event) => {
        window.clearTimeout(timeout);
        this.closed = true;
        if (!settled) {
          settle(
            new Error(
              event.reason
                ? `Gemini Live closed: ${event.reason}`
                : 'Gemini Live closed before the session was ready.',
            ),
          );
        }
        this.handlers.onClose({
          code: event.code,
          reason: event.reason,
          clean: event.wasClean,
        });
      };
    });
  }

  send(message: LiveClientMessage): void {
    if (!this.isOpen) {
      throw new Error('Gemini Live is not connected.');
    }
    this.socket?.send(JSON.stringify(message));
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.socket?.close(1000, 'Hop ended the session');
    this.socket = null;
  }
}

async function frameText(data: unknown): Promise<string> {
  if (typeof data === 'string') return data;
  if (data instanceof Blob) return data.text();
  if (data instanceof ArrayBuffer) return new TextDecoder().decode(data);
  return '';
}
