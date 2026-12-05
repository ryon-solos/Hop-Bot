export interface HopSettings {
  readonly idleSpeech: boolean;
  readonly saveHistory: boolean;
  readonly autoUpdate: boolean;
}

export interface HistoryTurn {
  readonly id: string;
  readonly role: 'user' | 'assistant';
  readonly text: string;
  readonly at: number;
}

export const defaultSettings: HopSettings = {
  idleSpeech: true,
  saveHistory: true,
  autoUpdate: true,
};

const SETTINGS_KEY = 'hop.settings.v1';
const HISTORY_KEY = 'hop.history.v1';
export const HISTORY_LIMIT = 80;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function browserStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function loadSettings(
  storage: StorageLike | null = browserStorage(),
): HopSettings {
  if (!storage) return defaultSettings;
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    if (!raw) return defaultSettings;
    const parsed = JSON.parse(raw) as Partial<HopSettings>;
    return {
      idleSpeech:
        typeof parsed.idleSpeech === 'boolean'
          ? parsed.idleSpeech
          : defaultSettings.idleSpeech,
      saveHistory:
        typeof parsed.saveHistory === 'boolean'
          ? parsed.saveHistory
          : defaultSettings.saveHistory,
      autoUpdate:
        typeof parsed.autoUpdate === 'boolean'
          ? parsed.autoUpdate
          : defaultSettings.autoUpdate,
    };
  } catch {
    return defaultSettings;
  }
}

export function saveSettings(
  settings: HopSettings,
  storage: StorageLike | null = browserStorage(),
): void {
  storage?.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadHistory(
  storage: StorageLike | null = browserStorage(),
): HistoryTurn[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isHistoryTurn)
      .slice(-HISTORY_LIMIT);
  } catch {
    return [];
  }
}

export function appendTurn(
  history: readonly HistoryTurn[],
  turn: { role: HistoryTurn['role']; text: string },
  limit = HISTORY_LIMIT,
  now = Date.now(),
): HistoryTurn[] {
  const text = turn.text.trim();
  if (!text) return [...history];
  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${now}-${Math.random().toString(16).slice(2)}`;
  const next = [...history, { id, role: turn.role, text, at: now }];
  return next.slice(-limit);
}

export function saveHistory(
  history: readonly HistoryTurn[],
  storage: StorageLike | null = browserStorage(),
): void {
  if (!storage) return;
  if (history.length === 0) {
    storage.removeItem(HISTORY_KEY);
    return;
  }
  storage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-HISTORY_LIMIT)));
}

function isHistoryTurn(value: unknown): value is HistoryTurn {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    (record.role === 'user' || record.role === 'assistant') &&
    typeof record.text === 'string' &&
    typeof record.at === 'number'
  );
}
