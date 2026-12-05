export interface CameraFrame {
  readonly data: string;
  readonly mimeType: 'image/jpeg';
}

const FRAME_INTERVAL_MS = 1000;
const MAX_WIDTH = 640;
const JPEG_QUALITY = 0.62;

/**
 * Streams the webcam into the preview element and hands one JPEG frame a
 * second to the live session. Frames stay in memory; nothing is recorded.
 */
export class CameraFeed {
  private stream: MediaStream | null = null;
  private timer: number | null = null;
  private stopped = false;
  private readonly canvas = document.createElement('canvas');

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly onFrame: (frame: CameraFrame) => void,
  ) {}

  async start(): Promise<void> {
    this.stopped = false;
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 640 },
        height: { ideal: 480 },
        facingMode: { ideal: 'user' },
      },
      audio: false,
    });

    // The toggle may have been switched off while the permission prompt was
    // open. Never leave a granted stream running behind a closed preview.
    if (this.stopped) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }

    this.stream = stream;
    this.video.srcObject = stream;
    this.video.muted = true;
    await this.video.play().catch(() => undefined);

    if (this.stopped) {
      this.stop();
      return;
    }

    this.capture();
    this.timer = window.setInterval(() => this.capture(), FRAME_INTERVAL_MS);
  }

  stop(): void {
    this.stopped = true;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    for (const track of this.stream?.getTracks() ?? []) track.stop();
    this.stream = null;
    this.video.srcObject = null;
  }

  private capture(): void {
    const width = this.video.videoWidth;
    const height = this.video.videoHeight;
    if (!width || !height) return;

    const scale = Math.min(1, MAX_WIDTH / width);
    this.canvas.width = Math.round(width * scale);
    this.canvas.height = Math.round(height * scale);

    const context = this.canvas.getContext('2d');
    if (!context) return;
    context.drawImage(this.video, 0, 0, this.canvas.width, this.canvas.height);

    const url = this.canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    const comma = url.indexOf(',');
    if (comma < 0 || comma === url.length - 1) return;
    this.onFrame({ data: url.slice(comma + 1), mimeType: 'image/jpeg' });
  }
}
