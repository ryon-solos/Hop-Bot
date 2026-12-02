export interface VideoCharacterAsset {
  readonly kind: 'video';
  readonly loop: string;
  readonly fallback?: string;
  readonly poster: string;
  readonly label: string;
}

export interface ImageCharacterAsset {
  readonly kind: 'image';
  readonly src: string;
  readonly label: string;
}

export type CharacterAsset = VideoCharacterAsset | ImageCharacterAsset;

const base = import.meta.env.BASE_URL;

/**
 * The character is data-driven so official artwork can replace the current
 * placeholder without touching the renderer. The alpha WebM is the preferred
 * source; the MP4 is a compatibility fallback for browsers without VP9 alpha.
 */
export const defaultCharacter: CharacterAsset = {
  kind: 'video',
  loop: `${base}character/hop-loop.webm`,
  fallback: `${base}character/hop-loop.mp4`,
  poster: `${base}character/poster.webp`,
  label: 'Hop',
};
