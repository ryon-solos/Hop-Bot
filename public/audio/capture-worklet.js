class HopCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000;
    this.samples = [];
    this.position = 0;
    this.output = [];
    this.muted = false;
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel || this.muted) return true;

    for (let index = 0; index < channel.length; index += 1) {
      this.samples.push(channel[index]);
    }

    while (this.position + 1 < this.samples.length) {
      const left = Math.floor(this.position);
      const fraction = this.position - left;
      const a = this.samples[left] ?? 0;
      const b = this.samples[left + 1] ?? a;
      const sample = Math.max(-1, Math.min(1, a + (b - a) * fraction));
      this.output.push(sample < 0 ? sample * 0x8000 : sample * 0x7fff);
      this.position += this.ratio;
    }

    const consumed = Math.floor(this.position);
    if (consumed > 1024) {
      this.samples.splice(0, consumed);
      this.position -= consumed;
    }

    if (this.output.length >= 640) {
      const pcm = Int16Array.from(this.output);
      this.output = [];
      this.port.postMessage(pcm.buffer, [pcm.buffer]);
    }

    return true;
  }
}

registerProcessor('hop-capture', HopCaptureProcessor);
