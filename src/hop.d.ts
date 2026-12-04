import type { LiveTokenResult } from '../shared/live-token-result';
import type { DownloadProgress, UpdateStatus } from '../shared/updates';

interface HopCredentialStatus {
  readonly configured: boolean;
  readonly secure: boolean;
}

interface HopInstallResult {
  readonly ok: boolean;
  readonly message: string;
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
  readonly checkForUpdates?: () => Promise<UpdateStatus>;
  readonly installUpdate?: () => Promise<HopInstallResult>;
  readonly openReleases?: () => Promise<void>;
  readonly onUpdateProgress?: (
    callback: (progress: DownloadProgress) => void,
  ) => () => void;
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
