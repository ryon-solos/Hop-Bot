import type { LiveGroundingMetadata } from './protocol';

export interface WebSource {
  readonly url: string;
  readonly title: string;
}

export function extractSources(
  metadata: LiveGroundingMetadata | undefined,
): WebSource[] {
  if (!metadata?.groundingChunks) return [];

  const seen = new Set<string>();
  const sources: WebSource[] = [];

  for (const chunk of metadata.groundingChunks) {
    const url = chunk.web?.uri?.trim();
    if (!url || seen.has(url)) continue;
    if (!/^https?:\/\//i.test(url)) continue;

    seen.add(url);
    let title = chunk.web?.title?.trim() ?? '';
    if (!title) {
      try {
        title = new URL(url).hostname.replace(/^www\./, '');
      } catch {
        title = url;
      }
    }

    sources.push({ url, title });
  }

  return sources.slice(0, 8);
}
