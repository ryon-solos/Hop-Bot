import type { CharacterState } from '../character/states';
import { MicrophoneCapture } from '../audio/capture';
import { PcmPlayer } from '../audio/playback';
import { base64ToPcm16, pcm16ToBase64 } from '../audio/pcm';
import { greetingInstruction, idleNudgeInstruction } from '../personality';
import { buildLiveSetup } from './config';
import { MockLiveTransport } from './mock';
import type { LiveServerMessage } from './protocol';
import { parseHopSignal, type HopSignal } from './signals';
import { extractSources, type WebSource } from './sources';
import {
  WebSocketLiveTransport,
  liveSocketUrl,
  type LiveTransport,
  type LiveTransportHandlers,
  type TransportCloseInfo,
} from './transport';

export interface AudioInput {
  readonly isMuted: boolean;
  start(
    onAudio: (pcm: ArrayBuffer) => void,
    onLevel?: (level: number) => void,
  ): Promise<void>;
  setMuted(muted: boolean): void;
  stop(): Promise<void>;
}

export interface AudioOutput {
  readonly isPlaying: boolean;
  ensure(): Promise<void>;
  enqueue(pcm: Int16Array): Promise<void>;
  flush(): void;
  setOnIdle(callback: (() => void) | null): void;
  dispose(): Promise<void>;
}

export interface LiveSessionEvents {
  readonly onState: (state: CharacterState) => void;
  readonly onReaction: (signal: HopSignal) => void;
  readonly onSources: (sources: readonly WebSource[]) => void;
  readonly onError: (message: string) => void;
  readonly onNotice?: (message: string) => void;
  readonly onTurn?: (turn: ConversationTurn) => void;
  readonly onLevel?: (level: number) => void;
}

export interface LiveSessionOptions {
  readonly getToken: () => Promise<string>;
  readonly events: LiveSessionEvents;
  readonly mock?: boolean;
  readonly useMicrophone?: boolean;
  readonly greeting?: boolean;
  readonly personality?: string;
  readonly capture?: AudioInput;
  readonly player?: AudioOutput;
  readonly createTransport?: (
    handlers: LiveTransportHandlers,
  ) => LiveTransport;
}

export interface ConversationTurn {
  readonly role: 'user' | 'assistant';
  readonly text: string;
}

const MAX_RECONNECTS = 2;
const QUOTA_CLOSE = /quota|exceeded|billing|resource_exhausted/i;

/**
 * Google rejects the whole setup when Google Search grounding is not part of
 * the key's plan, so the first such rejection drops grounding for the rest of
 * the app run. A restart re-probes it.
 */
let webSearchAvailable = true;

export function resetWebSearchAvailability(): void {
  webSearchAvailable = true;
}

export class LiveSession {
  private readonly options: LiveSessionOptions;
  private readonly events: LiveSessionEvents;
  private capture: AudioInput | null;
  private readonly player: AudioOutput;
  private transport: LiveTransport | null = null;
  private active = false;
  private intentionalClose = false;
  private setupComplete = false;
  private muted = false;
  private resumeHandle: string | undefined;
  private reconnectAttempts = 0;
  private retriedWithoutSearch = false;
  private awaitingTurn = false;
  private interruptedTimer: ReturnType<typeof setTimeout> | undefined;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  private currentState: CharacterState = 'idle';
  private inputText = '';
  private outputText = '';

  constructor(options: LiveSessionOptions) {
    this.options = options;
    this.events = options.events;
    this.capture = options.capture ?? null;
    this.player = options.player ?? new PcmPlayer();
    this.player.setOnIdle(() => this.onPlaybackIdle());
  }

  get isActive(): boolean {
    return this.active;
  }

  get isMuted(): boolean {
    return this.muted;
  }

  get state(): CharacterState {
    return this.currentState;
  }

  async start(): Promise<void> {
    if (this.active) return;
    this.intentionalClose = false;
    this.setupComplete = false;
    this.reconnectAttempts = 0;
    this.retriedWithoutSearch = false;
    this.setState('connecting');

    try {
      await this.player.ensure();

      if (this.options.useMicrophone === false) {
        this.capture = null;
      } else {
        this.capture ??= new MicrophoneCapture();
        await this.capture.start(
          (pcm) => this.sendAudio(pcm),
          (level) => this.events.onLevel?.(level),
        );
        this.capture.setMuted(this.muted);
      }

      const token = await this.options.getToken();
      const transport = this.createTransport();
      this.transport = transport;

      await transport.connect(
        this.options.mock ? 'mock://live' : liveSocketUrl(token),
      );

      transport.send(
        buildLiveSetup({
          personality: this.options.personality,
          webSearch: webSearchAvailable,
        }),
      );
    } catch (error) {
      await this.cleanup();
      this.setState('error');
      throw normalizeError(error);
    }
  }

  async stop(): Promise<void> {
    this.intentionalClose = true;
    await this.cleanup();
    this.setState('idle');
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.capture?.setMuted(muted);
    if (!this.active || !this.setupComplete) return;
    if (muted) {
      this.setState('muted');
    } else if (this.currentState === 'muted') {
      this.setState('listening');
    }
  }

  nudgeIdle(): boolean {
    if (!this.active || !this.setupComplete) return false;
    if (this.currentState !== 'listening') return false;
    this.sendText(idleNudgeInstruction);
    return true;
  }

  sendText(text: string): void {
    if (!this.transport?.isOpen) return;
    this.transport.send({
      clientContent: {
        turns: [{ role: 'user', parts: [{ text }] }],
        turnComplete: true,
      },
    });
  }

  sendVideoFrame(data: string, mimeType = 'image/jpeg'): void {
    if (!this.transport?.isOpen || !this.setupComplete) return;
    try {
      this.transport.send({
        realtimeInput: { mediaChunks: [{ mimeType, data }] },
      });
    } catch {
      // A closing socket will be handled by onClose.
    }
  }

  private createTransport(): LiveTransport {
    const handlers: LiveTransportHandlers = {
      onMessage: (message) => this.handleMessage(message),
      onClose: (info) => this.handleClose(info),
      onError: (error) => this.handleTransportError(error),
    };

    if (this.options.createTransport) {
      return this.options.createTransport(handlers);
    }
    if (this.options.mock) {
      return new MockLiveTransport(handlers);
    }
    return new WebSocketLiveTransport(handlers);
  }

  private handleMessage(message: LiveServerMessage): void {
    if (message.error) {
      this.fail(message.error.message ?? 'Gemini reported an error.');
      return;
    }

    if (message.setupComplete) {
      this.setupComplete = true;
      this.active = true;
      this.reconnectAttempts = 0;
      this.setState(this.muted ? 'muted' : 'listening');
      if (this.options.greeting !== false && !this.resumeHandle) {
        this.sendText(greetingInstruction);
      }
      return;
    }

    if (message.serverContent) {
      this.handleServerContent(message.serverContent);
    }

    if (message.toolCall?.functionCalls?.length) {
      this.handleToolCalls(message.toolCall.functionCalls);
    }

    if (message.sessionResumptionUpdate?.newHandle) {
      this.resumeHandle = message.sessionResumptionUpdate.newHandle;
    }

    if (message.goAway) {
      this.scheduleReconnect('Gemini is rotating the session.');
    }
  }

  private handleServerContent(
    content: NonNullable<LiveServerMessage['serverContent']>,
  ): void {
    if (content.inputTranscription?.text) {
      this.inputText = mergeTranscription(
        this.inputText,
        content.inputTranscription.text,
      );
    }

    if (content.outputTranscription?.text) {
      this.outputText = mergeTranscription(
        this.outputText,
        content.outputTranscription.text,
      );
    }

    if (content.interrupted) {
      this.flushTurn();
      this.awaitingTurn = false;
      this.player.flush();
      this.setState('interrupted');
      clearTimeout(this.interruptedTimer);
      this.interruptedTimer = setTimeout(() => {
        if (this.active) this.setState(this.muted ? 'muted' : 'listening');
      }, 650);
    }

    const parts = content.modelTurn?.parts ?? [];
    for (const part of parts) {
      const data = part.inlineData?.data;
      if (!data) continue;
      const pcm = base64ToPcm16(data);
      if (pcm.length === 0) continue;
      this.awaitingTurn = true;
      this.setState('speaking');
      void this.player.enqueue(pcm).catch((error: unknown) => {
        this.events.onError(normalizeError(error).message);
      });
    }

    if (content.groundingMetadata) {
      const sources = extractSources(content.groundingMetadata);
      if (sources.length > 0) this.events.onSources(sources);
    }

    if (content.turnComplete || content.generationComplete) {
      this.flushTurn();
      this.awaitingTurn = false;
      if (!this.player.isPlaying) {
        this.setState(this.muted ? 'muted' : 'listening');
      }
    }
  }

  private handleToolCalls(
    calls: NonNullable<NonNullable<LiveServerMessage['toolCall']>['functionCalls']>,
  ): void {
    if (!this.transport?.isOpen) return;

    const responses = calls.map((call) => {
      if (call.name === 'hop_signal') {
        const signal = parseHopSignal(call.args);
        if (signal) this.events.onReaction(signal);
        return {
          id: call.id,
          name: call.name,
          response: { result: 'ok', scheduling: 'SILENT' },
        };
      }

      return {
        id: call.id,
        name: call.name ?? 'unknown',
        response: { error: 'Unsupported tool' },
      };
    });

    this.transport.send({
      toolResponse: { functionResponses: responses },
    });
  }

  private flushTurn(): void {
    const input = this.inputText.trim();
    const output = this.outputText.trim();
    this.inputText = '';
    this.outputText = '';
    if (input) {
      this.events.onTurn?.({ role: 'user', text: input });
    }
    if (output) {
      this.events.onTurn?.({ role: 'assistant', text: output });
    }
  }

  private onPlaybackIdle(): void {
    if (!this.active || this.awaitingTurn) return;
    if (this.currentState === 'interrupted') return;
    this.setState(this.muted ? 'muted' : 'listening');
  }

  private sendAudio(buffer: ArrayBuffer): void {
    if (!this.transport?.isOpen || this.muted) return;
    try {
      this.transport.send({
        realtimeInput: {
          audio: {
            mimeType: 'audio/pcm',
            data: pcm16ToBase64(buffer),
          },
        },
      });
    } catch {
      // A closing socket will be handled by onClose.
    }
  }

  private handleClose(info: TransportCloseInfo): void {
    if (this.intentionalClose) return;

    const detail = info.reason
      ? `Gemini closed the session: ${info.reason}`
      : 'Gemini closed the session.';

    // A socket that closes before setup completes never retries, so without
    // this the app waits on "Connecting…" forever with the mic still open.
    if (!this.active) {
      if (!this.setupComplete) {
        if (
          webSearchAvailable &&
          !this.retriedWithoutSearch &&
          QUOTA_CLOSE.test(info.reason)
        ) {
          this.retriedWithoutSearch = true;
          webSearchAvailable = false;
          this.events.onNotice?.(
            'Web search is not available on this Gemini plan. Hop is continuing without it.',
          );
          void this.retryWithoutSearch();
          return;
        }
        this.fail(detail);
      }
      return;
    }

    this.events.onError(detail);
    this.scheduleReconnect(info.reason);
  }

  /**
   * Ends a session that cannot continue: reports the failure, shows the error
   * state, and releases the microphone and socket so Start begins cleanly.
   */
  private fail(message: string): void {
    if (this.intentionalClose) return;
    this.intentionalClose = true;
    this.events.onError(message);
    this.setState('error');
    void this.cleanup();
  }

  /**
   * Re-opens the session without Google Search grounding after a plan rejects
   * it, keeping the microphone and player alive so the user sees a reconnect
   * instead of an error.
   */
  private async retryWithoutSearch(): Promise<void> {
    this.transport?.close();
    this.transport = null;
    this.setupComplete = false;
    this.setState('connecting');

    try {
      const token = await this.options.getToken();
      const transport = this.createTransport();
      this.transport = transport;
      await transport.connect(
        this.options.mock ? 'mock://live' : liveSocketUrl(token),
      );
      transport.send(
        buildLiveSetup({
          personality: this.options.personality,
          webSearch: false,
        }),
      );
    } catch (error) {
      this.fail(normalizeError(error).message);
    }
  }

  private handleTransportError(error: Error): void {
    if (this.intentionalClose) return;
    this.events.onError(error.message);
  }

  private scheduleReconnect(reason: string): void {
    if (!this.active || this.intentionalClose) return;
    if (this.reconnectAttempts >= MAX_RECONNECTS) {
      this.events.onError('The live session could not be restored.');
      this.setState('error');
      return;
    }

    this.reconnectAttempts += 1;
    this.setState('connecting');
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      void this.reconnect(reason);
    }, 350 * this.reconnectAttempts);
  }

  private async reconnect(reason: string): Promise<void> {
    if (!this.active || this.intentionalClose) return;
    this.transport?.close();
    this.transport = null;
    this.setupComplete = false;

    try {
      const token = await this.options.getToken();
      const transport = this.createTransport();
      this.transport = transport;
      await transport.connect(
        this.options.mock ? 'mock://live' : liveSocketUrl(token),
      );
      transport.send(
        buildLiveSetup({
          personality: this.options.personality,
          resumeHandle: this.resumeHandle,
          webSearch: webSearchAvailable,
        }),
      );
    } catch (error) {
      if (this.reconnectAttempts >= MAX_RECONNECTS) {
        this.events.onError(normalizeError(error).message);
        this.setState('error');
        return;
      }
      this.scheduleReconnect(reason);
    }
  }

  private setState(state: CharacterState): void {
    if (this.currentState === state) return;
    this.currentState = state;
    this.events.onState(state);
  }

  private async cleanup(): Promise<void> {
    clearTimeout(this.reconnectTimer);
    clearTimeout(this.interruptedTimer);
    this.active = false;
    this.setupComplete = false;
    this.awaitingTurn = false;
    this.inputText = '';
    this.outputText = '';
    this.transport?.close();
    this.transport = null;
    await this.capture?.stop();
    this.capture = null;
    this.player.flush();
    await this.player.dispose();
  }
}

export function mergeTranscription(current: string, incoming: string): string {
  const next = incoming.trim();
  if (!next) return current;
  if (!current) return next;
  if (next.startsWith(current)) return next;
  if (current.endsWith(next)) return current;
  return `${current} ${next}`;
}

function normalizeError(error: unknown): Error {
  if (error instanceof Error) return error;
  return new Error(String(error));
}
