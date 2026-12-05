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
  /** Draws live eyes over the artwork; artwork should be a blink frame. */
  readonly eyes?: boolean;
}

export type CharacterAsset = VideoCharacterAsset | ImageCharacterAsset;

const base = import.meta.env.BASE_URL;

/**
 * The character is data-driven so official artwork can replace the current
 * still without touching the renderer. Custom artwork may still be a video;
 * the default still leaves the eyes free to track the pointer.
 */
export const defaultCharacter: CharacterAsset = {
  kind: 'image',
  src: `${base}character/hop-orb.webp`,
  label: 'Hop',
  eyes: true,
};
