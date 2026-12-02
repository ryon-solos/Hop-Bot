export const characterStates = [
  'idle',
  'connecting',
  'listening',
  'thinking',
  'searching',
  'speaking',
  'interrupted',
  'muted',
  'error',
] as const;

export type CharacterState = (typeof characterStates)[number];

export interface CharacterStateMeta {
  readonly label: string;
  readonly line: string;
  readonly accent: string;
}

export const characterStateMeta: Record<CharacterState, CharacterStateMeta> = {
  idle: {
    label: 'Online',
    line: "I'm here. Just finding my voice.",
    accent: '#6ef4ff',
  },
  connecting: {
    label: 'Connecting',
    line: 'Waking up…',
    accent: '#ffc46b',
  },
  listening: {
    label: 'Listening',
    line: "Go ahead. I'm listening.",
    accent: '#6ef4ff',
  },
  thinking: {
    label: 'Thinking',
    line: 'Give me a second.',
    accent: '#a78bfa',
  },
  searching: {
    label: 'Researching',
    line: "Checking the web. I'll bring receipts.",
    accent: '#7dd3fc',
  },
  speaking: {
    label: 'Speaking',
    line: '…',
    accent: '#ffb199',
  },
  interrupted: {
    label: 'Interrupted',
    line: "Go on. I'm still here.",
    accent: '#ff6f61',
  },
  muted: {
    label: 'Mic off',
    line: "Mic's off.",
    accent: '#8b9097',
  },
  error: {
    label: 'Offline',
    line: 'That connection dropped. Give me a moment.',
    accent: '#ff6f61',
  },
};

export function isCharacterState(value: unknown): value is CharacterState {
  return typeof value === 'string' && (characterStates as readonly string[]).includes(value);
}
