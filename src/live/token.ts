import type { LiveTokenResult } from '../../shared/live-token-result';

/**
 * Fetches a short-lived Live token from the native shell or the dev proxy. The
 * long-lived API key never enters the renderer.
 */
export async function requestLiveToken(): Promise<LiveTokenResult> {
  if (window.hop?.getLiveToken) {
    return window.hop.getLiveToken();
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
