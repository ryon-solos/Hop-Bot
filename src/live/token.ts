import type { LiveTokenResult } from '../../shared/live-token-result';
import type { CapacitorGlobal } from '@capacitor/core';

/**
 * Fetches a short-lived Live token from the native shell or the dev proxy. The
 * long-lived API key never enters the renderer.
 */
export async function requestLiveToken(): Promise<LiveTokenResult> {
  if (window.hop?.getLiveToken) {
    return window.hop.getLiveToken();
  }

  if (isAndroidApp()) {
    const { HopCredentials } = await import('../native/hopNative');
    return HopCredentials.getLiveToken();
  }

  try {
    const response = await fetch('/api/live-token', { method: 'POST' });
    return (await response.json()) as LiveTokenResult;
  } catch {
    return {
      ok: false,
      code: 'NETWORK',
      message:
        'No secure token service is available. Run Hop in the desktop app or configure the dev server.',
    };
  }
}

function isAndroidApp(): boolean {
  const capacitor = (window as unknown as { Capacitor?: CapacitorGlobal })
    .Capacitor;
  return Boolean(
    capacitor?.isNativePlatform && capacitor.getPlatform?.() === 'android',
  );
}
