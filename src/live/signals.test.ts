import { describe, expect, it } from 'vitest';
import { parseHopSignal } from './signals';

describe('hop signal parsing', () => {
  it('accepts a complete signal', () => {
    expect(
      parseHopSignal({ emoji: 'fire', mood: 'amused', activity: 'speaking' }),
    ).toEqual({ emoji: 'fire', mood: 'amused', activity: 'speaking' });
  });

  it('rejects unknown or missing emoji', () => {
    expect(parseHopSignal({ emoji: 'banana' })).toBeNull();
    expect(parseHopSignal({ mood: 'warm' })).toBeNull();
    expect(parseHopSignal(null)).toBeNull();
  });

  it('falls back to safe mood and activity values', () => {
    expect(parseHopSignal({ emoji: 'heart', mood: 'furious' })).toEqual({
      emoji: 'heart',
      mood: 'curious',
      activity: 'speaking',
    });
  });
});
