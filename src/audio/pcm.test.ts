import { describe, expect, it } from 'vitest';
import {
  base64ToPcm16,
  int16ToFloat32,
  pcm16ToBase64,
  rmsFromInt16,
  tonePcm,
} from './pcm';

describe('pcm helpers', () => {
  it('round-trips Int16 audio through base64', () => {
    const original = new Int16Array([0, 1, -1, 32767, -32768, 1234]);
    const encoded = pcm16ToBase64(original.buffer);
    const decoded = base64ToPcm16(encoded);
    expect(Array.from(decoded)).toEqual(Array.from(original));
  });

  it('converts Int16 to float without clipping', () => {
    const floats = int16ToFloat32(new Int16Array([0, 16384, -32768]));
    expect(floats[0]).toBe(0);
    expect(floats[1]).toBeCloseTo(0.5);
    expect(floats[2]).toBe(-1);
  });

  it('measures level and generates bounded tones', () => {
    expect(rmsFromInt16(new Int16Array())).toBe(0);
    expect(rmsFromInt16(new Int16Array([0, 0, 0]))).toBe(0);

    const tone = tonePcm(0.2, 440);
    expect(tone).toHaveLength(4800);
    const peak = Math.max(...Array.from(tone));
    expect(peak).toBeGreaterThan(1000);
    expect(peak).toBeLessThanOrEqual(32767);
  });
});
