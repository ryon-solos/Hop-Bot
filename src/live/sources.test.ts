import { describe, expect, it } from 'vitest';
import { extractSources } from './sources';

describe('grounding sources', () => {
  it('keeps only real web sources and removes duplicates', () => {
    const sources = extractSources({
      groundingChunks: [
        {
          web: {
            uri: 'https://example.com/story',
            title: 'Example story',
          },
        },
        {
          web: {
            uri: 'https://example.com/story',
            title: 'Duplicate',
          },
        },
        {
          web: {
            uri: 'https://news.example.org/item',
          },
        },
        { web: { uri: 'javascript:alert(1)' } },
        { web: {} },
      ],
    });

    expect(sources).toEqual([
      { url: 'https://example.com/story', title: 'Example story' },
      { url: 'https://news.example.org/item', title: 'news.example.org' },
    ]);
  });

  it('handles missing metadata', () => {
    expect(extractSources(undefined)).toEqual([]);
    expect(extractSources({})).toEqual([]);
  });
});
