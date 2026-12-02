export interface ReactionEmoji {
  readonly key: string;
  readonly emoji: string;
  readonly file: string;
  readonly label: string;
}

export const reactionEmoji = [
  { key: 'laugh', emoji: '😂', file: '1f602.svg', label: 'laughing' },
  { key: 'skull', emoji: '💀', file: '1f480.svg', label: 'dead' },
  { key: 'think', emoji: '🤔', file: '1f914.svg', label: 'thinking' },
  { key: 'fire', emoji: '🔥', file: '1f525.svg', label: 'fire' },
  { key: 'heart', emoji: '❤️', file: '2764.svg', label: 'love' },
  { key: 'cool', emoji: '😎', file: '1f60e.svg', label: 'cool' },
  { key: 'sob', emoji: '😭', file: '1f62d.svg', label: 'crying' },
  { key: 'eyes', emoji: '👀', file: '1f440.svg', label: 'watching' },
  { key: 'sparkle', emoji: '✨', file: '2728.svg', label: 'sparkles' },
  { key: 'smirk', emoji: '😏', file: '1f60f.svg', label: 'smirking' },
] as const satisfies readonly ReactionEmoji[];

export type ReactionKey = (typeof reactionEmoji)[number]['key'];

export function emojiAssetUrl(file: string): string {
  const base = import.meta.env.BASE_URL;
  return `${base.endsWith('/') ? base : `${base}/`}emoji/${file}`;
}

export function getReaction(key: ReactionKey): ReactionEmoji {
  return reactionEmoji.find((reaction) => reaction.key === key) ?? reactionEmoji[0];
}

export function randomReaction(): ReactionEmoji {
  const index = Math.floor(Math.random() * reactionEmoji.length);
  return reactionEmoji[index] ?? reactionEmoji[0];
}
