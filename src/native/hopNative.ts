import { Capacitor, CapacitorHttp, registerPlugin } from '@capacitor/core';
import { parseManifest, resolveUpdateStatus } from '../../shared/updates';
import type { LiveTokenResult } from '../../shared/live-token-result';
import type { UpdateStatus } from '../../shared/updates';

export interface NativeCredentialStatus {
  readonly configured: boolean;
  readonly secure: boolean;
}

export interface NativeInstallResult {
  readonly ok: boolean;
  readonly message: string;
  readonly needsPermission?: boolean;
}

export interface HopCredentialsPlugin {
  getStatus(): Promise<NativeCredentialStatus>;
  setApiKey(options: { key: string }): Promise<NativeCredentialStatus>;
  clearApiKey(): Promise<NativeCredentialStatus>;
  getLiveToken(): Promise<LiveTokenResult>;
}

export interface HopUpdaterPlugin {
  canAutoInstall(): Promise<{ value: boolean }>;
  openInstallSettings(): Promise<void>;
  install(options: {
    url: string;
    sha256: string;
    version: string;
  }): Promise<NativeInstallResult>;
}

export const HopCredentials = registerPlugin<HopCredentialsPlugin>(
  'HopCredentials',
);
export const HopUpdater = registerPlugin<HopUpdaterPlugin>('HopUpdater');

export const nativePlatform: string | null =
  Capacitor.isNativePlatform() ? Capacitor.getPlatform() : null;

export const isAndroidApp = nativePlatform === 'android';

export async function checkNativeUpdates(
  currentVersion: string,
): Promise<UpdateStatus> {
  const manifestUrl =
    'https://github.com/ryon-solos/Hop-Bot/releases/latest/download/update-manifest.json';

  try {
    const response = await CapacitorHttp.get({
      url: manifestUrl,
      headers: { Accept: 'application/json' },
      readTimeout: 20_000,
      connectTimeout: 10_000,
    });
    if (response.status === 404) {
      return {
        kind: 'unsupported',
        message: 'There is no published Hop release yet.',
      };
    }
    if (response.status < 200 || response.status >= 300) {
      return {
        kind: 'error',
        message: `The update server answered ${response.status}.`,
      };
    }

    const payload =
      typeof response.data === 'string'
        ? JSON.parse(response.data)
        : response.data;
    const manifest = parseManifest(payload);
    if (!manifest) {
      return {
        kind: 'error',
        message: 'The update manifest is malformed or failed its security checks.',
      };
    }

    const permission = await HopUpdater.canAutoInstall();
    return resolveUpdateStatus(
      currentVersion,
      manifest,
      'android',
      permission.value,
    );
  } catch {
    return {
      kind: 'error',
      message: 'Could not reach the update server. Check your connection.',
    };
  }
}
