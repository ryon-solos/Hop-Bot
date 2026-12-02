import type { LiveTokenResult } from '../shared/live-token-result';

interface HopCredentialStatus {
  readonly configured: boolean;
  readonly secure: boolean;
}

interface HopBridge {
  readonly platform: string;
  readonly versions: {
    readonly electron: string;
    readonly chrome: string;
  };
  readonly getLiveToken?: () => Promise<LiveTokenResult>;
  readonly getCredentialStatus?: () => Promise<HopCredentialStatus>;
  readonly setCredential?: (key: string) => Promise<HopCredentialStatus>;
  readonly clearCredential?: () => Promise<HopCredentialStatus>;
  readonly toggleFullscreen?: () => Promise<boolean>;
  readonly isFullscreen?: () => Promise<boolean>;
  readonly onFullscreenChange?: (callback: (fullscreen: boolean) => void) => void;
}

declare global {
  interface Window {
    hop?: HopBridge;
  }
}

export {};
