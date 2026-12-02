import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  getReaction,
  randomReaction,
  reactionEmoji,
  type ReactionKey,
} from './reactions';

const emojiDirectory = fileURLToPath(new URL('../../public/emoji/', import.meta.url));

describe('reaction set', () => {
  it('contains ten unique keys and files', () => {
    expect(reactionEmoji).toHaveLength(10);
    expect(new Set(reactionEmoji.map((reaction) => reaction.key)).size).toBe(10);
    expect(new Set(reactionEmoji.map((reaction) => reaction.file)).size).toBe(10);
  });

  it('ships every referenced Twemoji SVG', () => {
    for (const reaction of reactionEmoji) {
      const svg = readFileSync(`${emojiDirectory}${reaction.file}`, 'utf8');
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg).toContain('</svg>');
    }
  });

  it('ships the Twemoji graphics license', () => {
    const license = readFileSync(`${emojiDirectory}LICENSE-GRAPHICS`, 'utf8');
    expect(license).toContain('Attribution 4.0 International');
  });

  it('looks up known reactions and rejects unknown keys', () => {
    expect(getReaction('fire').emoji).toBe('🔥');
    expect(getReaction('missing' as ReactionKey).key).toBe('laugh');
  });

  it('random reactions come from the allowed set', () => {
    for (let index = 0; index < 50; index += 1) {
      const random = randomReaction();
      expect(reactionEmoji.some((reaction) => reaction.key === random.key)).toBe(true);
    }
  });
});
