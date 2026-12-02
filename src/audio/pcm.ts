export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(
      ...bytes.subarray(index, Math.min(index + chunkSize, bytes.length)),
    );
  }
  return btoa(binary);
}

export function pcm16ToBase64(buffer: ArrayBuffer): string {
  return bytesToBase64(new Uint8Array(buffer));
}

export function base64ToPcm16(base64: string): Int16Array {
  const bytes = base64ToBytes(base64);
  return new Int16Array(
    bytes.buffer,
    bytes.byteOffset,
    Math.floor(bytes.byteLength / 2),
  );
}

export function int16ToFloat32(pcm: Int16Array): Float32Array<ArrayBuffer> {
  const output = new Float32Array(pcm.length);
  for (let index = 0; index < pcm.length; index += 1) {
    output[index] = (pcm[index] ?? 0) / 0x8000;
  }
  return output;
}

export function rmsFromInt16(pcm: Int16Array): number {
  if (pcm.length === 0) return 0;
  let sum = 0;
  for (let index = 0; index < pcm.length; index += 1) {
    const sample = (pcm[index] ?? 0) / 0x8000;
    sum += sample * sample;
  }
  return Math.sqrt(sum / pcm.length);
}

export function tonePcm(
  durationSeconds: number,
  frequency: number,
  sampleRate = 24_000,
  amplitude = 0.12,
): Int16Array {
  const length = Math.floor(durationSeconds * sampleRate);
  const output = new Int16Array(length);
  for (let index = 0; index < length; index += 1) {
    const envelope = Math.min(1, index / (sampleRate * 0.04), (length - index) / (sampleRate * 0.08));
    output[index] = Math.round(
      Math.sin((2 * Math.PI * frequency * index) / sampleRate) *
        amplitude *
        envelope *
        0x7fff,
    );
  }
  return output;
}
