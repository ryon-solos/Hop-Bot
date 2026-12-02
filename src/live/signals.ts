import type { ReactionKey } from '../character/reactions';

export const hopMoods = [
  'curious',
  'warm',
  'amused',
  'impressed',
  'concerned',
  'thoughtful',
  'excited',
  'chill',
] as const;

export type HopMood = (typeof hopMoods)[number];

export const hopActivities = [
  'listening',
  'thinking',
  'searching',
  'speaking',
  'idle',
] as const;

export type HopActivity = (typeof hopActivities)[number];

export interface HopSignal {
  readonly emoji: ReactionKey;
  readonly mood: HopMood;
  readonly activity: HopActivity;
}

const validEmoji = new Set<string>([
  'laugh',
  'skull',
  'think',
  'fire',
  'heart',
  'cool',
  'sob',
  'eyes',
  'sparkle',
  'smirk',
]);

const validMoods = new Set<string>(hopMoods);
const validActivities = new Set<string>(hopActivities);

export function parseHopSignal(args: unknown): HopSignal | null {
  if (!args || typeof args !== 'object') return null;
  const record = args as Record<string, unknown>;
  const emoji = typeof record.emoji === 'string' ? record.emoji : '';
  if (!validEmoji.has(emoji)) return null;

  const mood = typeof record.mood === 'string' ? record.mood : 'curious';
  const activity =
    typeof record.activity === 'string' ? record.activity : 'speaking';

  return {
    emoji: emoji as ReactionKey,
    mood: (validMoods.has(mood) ? mood : 'curious') as HopMood,
    activity: (validActivities.has(activity)
      ? activity
      : 'speaking') as HopActivity,
  };
}
