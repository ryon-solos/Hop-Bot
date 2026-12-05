import { describe, expect, it } from 'vitest';
import {
  appendTurn,
  defaultSettings,
  HISTORY_LIMIT,
  loadHistory,
  loadSettings,
  saveHistory,
  saveSettings,
  type StorageLike,
} from './storage';

class MemoryStorage implements StorageLike {
  private values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }
}

describe('settings storage', () => {
  it('round-trips settings and falls back to defaults', () => {
    const storage = new MemoryStorage();
    expect(loadSettings(storage)).toEqual(defaultSettings);

    saveSettings(
      { idleSpeech: false, saveHistory: false, autoUpdate: false },
      storage,
    );
    expect(loadSettings(storage)).toEqual({
      idleSpeech: false,
      saveHistory: false,
      autoUpdate: false,
    });
  });

  it('ignores corrupt settings', () => {
    const storage = new MemoryStorage();
    storage.setItem('hop.settings.v1', '{oops');
    expect(loadSettings(storage)).toEqual(defaultSettings);
  });
});

describe('conversation history', () => {
  it('caps history and trims empty turns', () => {
    const storage = new MemoryStorage();
    let history = appendTurn([], { role: 'user', text: ' Hello ' }, 2);
    history = appendTurn(history, { role: 'assistant', text: 'Hi' }, 2);
    history = appendTurn(history, { role: 'user', text: 'Third' }, 2);
    history = appendTurn(history, { role: 'assistant', text: '  ' }, 2);

    expect(history).toHaveLength(2);
    expect(history.map((turn) => turn.text)).toEqual(['Hi', 'Third']);

    saveHistory(history, storage);
    expect(loadHistory(storage)).toEqual(history);
  });

  it('drops malformed entries and removes empty history', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      'hop.history.v1',
      JSON.stringify([
        { id: 'a', role: 'user', text: 'ok', at: 1 },
        { id: 'b', role: 'system', text: 'nope', at: 2 },
        'nope',
      ]),
    );
    expect(loadHistory(storage)).toHaveLength(1);

    saveHistory([], storage);
    expect(storage.getItem('hop.history.v1')).toBeNull();
  });

  it('keeps at most the history limit', () => {
    let history: ReturnType<typeof appendTurn> = [];
    for (let index = 0; index < HISTORY_LIMIT + 5; index += 1) {
      history = appendTurn(history, {
        role: 'user',
        text: `turn ${index}`,
      });
    }
    expect(history).toHaveLength(HISTORY_LIMIT);
  });
});
