import { describe, expect, it } from 'vitest';
import {
  characterStateMeta,
  characterStates,
  isCharacterState,
} from './states';

describe('character states', () => {
  it('defines metadata for every state', () => {
    for (const state of characterStates) {
      const meta = characterStateMeta[state];
      expect(meta.label.length).toBeGreaterThan(0);
      expect(meta.line.length).toBeGreaterThan(0);
      expect(meta.accent).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('has a unique status label per state', () => {
    const labels = characterStates.map((state) => characterStateMeta[state].label);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('guards unknown state values', () => {
    expect(isCharacterState('listening')).toBe(true);
    expect(isCharacterState('dancing')).toBe(false);
    expect(isCharacterState(null)).toBe(false);
  });
});
