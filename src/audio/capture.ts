import { rmsFromInt16 } from './pcm';

const TARGET_RATE = 16_000;

export class MicrophoneCapture {
  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private worklet: AudioWorkletNode | null = null;
  private sink: GainNode | null = null;
  private muted = false;
  private onAudio: ((pcm: ArrayBuffer) => void) | null = null;
  private onLevel: ((level: number) => void) | null = null;

  get isMuted(): boolean {
    return this.muted;
  }

  async start(
    onAudio: (pcm: ArrayBuffer) => void,
    onLevel?: (level: number) => void,
  ): Promise<void> {
    if (this.context) return;
    this.onAudio = onAudio;
    this.onLevel = onLevel ?? null;

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone access is not available in this environment.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    this.stream = stream;

    const context = await createCaptureContext();
    this.context = context;
    await context.audioWorklet.addModule(
      `${import.meta.env.BASE_URL}audio/capture-worklet.js`,
    );

    const source = context.createMediaStreamSource(stream);
    const worklet = new AudioWorkletNode(context, 'hop-capture');
    const sink = context.createGain();
    sink.gain.value = 0;

    worklet.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
      if (this.muted) return;
      const buffer = event.data;
      this.onLevel?.(rmsFromInt16(new Int16Array(buffer)));
      this.onAudio?.(buffer);
    };

    source.connect(worklet);
    worklet.connect(sink);
    sink.connect(context.destination);

    this.source = source;
    this.worklet = worklet;
    this.sink = sink;

    await context.resume();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  async stop(): Promise<void> {
    this.worklet?.port.close();
    this.worklet?.disconnect();
    this.source?.disconnect();
    this.sink?.disconnect();
    this.stream?.getTracks().forEach((track) => track.stop());
    const context = this.context;
    this.context = null;
    this.stream = null;
    this.source = null;
    this.worklet = null;
    this.sink = null;
    this.onAudio = null;
    this.onLevel = null;
    if (context && context.state !== 'closed') {
      await context.close().catch(() => undefined);
    }
  }
}

async function createCaptureContext(): Promise<AudioContext> {
  try {
    return new AudioContext({
      sampleRate: TARGET_RATE,
      latencyHint: 'interactive',
    });
  } catch {
    return new AudioContext({ latencyHint: 'interactive' });
  }
}
