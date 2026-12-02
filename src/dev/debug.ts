import type { CharacterState } from '../character/states';
import type { ReactionKey } from '../character/reactions';

export interface HopDebugApi {
  readonly setState: (state: CharacterState) => void;
  readonly react: (key?: ReactionKey) => void;
  readonly toggleFullscreen: () => Promise<void>;
}

declare global {
  interface Window {
    __hopDebug?: HopDebugApi;
  }
}

export {};
