import { useCallback, useEffect, useState } from 'react';

export interface CredentialState {
  readonly supported: boolean;
  readonly loaded: boolean;
  readonly configured: boolean;
  readonly secure: boolean;
}

const unsupported: CredentialState = {
  supported: false,
  loaded: true,
  configured: false,
  secure: false,
};

async function isAndroidApp(): Promise<boolean> {
  const { isAndroidApp } = await import('../native/hopNative');
  return isAndroidApp;
}

export function useCredentials() {
  const [state, setState] = useState<CredentialState>({
    supported: Boolean(window.hop?.getCredentialStatus),
    loaded: false,
    configured: false,
    secure: false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (window.hop?.getCredentialStatus) {
      try {
        const status = await window.hop.getCredentialStatus();
        setState({ supported: true, loaded: true, ...status });
      } catch {
        setState({ supported: true, loaded: true, configured: false, secure: false });
      }
      return;
    }

    if (await isAndroidApp()) {
      const { HopCredentials } = await import('../native/hopNative');
      try {
        const status = await HopCredentials.getStatus();
        setState({ supported: true, loaded: true, ...status });
      } catch {
        setState({ supported: true, loaded: true, configured: false, secure: false });
      }
      return;
    }

    setState(unsupported);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const save = useCallback(async (key: string) => {
    setBusy(true);
    setError(null);
    try {
      if (window.hop?.setCredential) {
        const status = await window.hop.setCredential(key);
        setState({ supported: true, loaded: true, ...status });
        return status;
      }
      if (await isAndroidApp()) {
        const { HopCredentials } = await import('../native/hopNative');
        const status = await HopCredentials.setApiKey({ key });
        setState({ supported: true, loaded: true, ...status });
        return status;
      }
      throw new Error(
        'Saving a key requires the desktop or Android app. In the browser preview, use .env.local.',
      );
    } catch (caught) {
      const message =
        caught instanceof Error
          ? caught.message.replace(
              /^Error invoking remote method '[^']+': Error: /,
              '',
            )
          : 'Could not save the API key.';
      setError(message);
      throw caught;
    } finally {
      setBusy(false);
    }
  }, []);

  const clear = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      if (window.hop?.clearCredential) {
        const status = await window.hop.clearCredential();
        setState({ supported: true, loaded: true, ...status });
      } else if (await isAndroidApp()) {
        const { HopCredentials } = await import('../native/hopNative');
        const status = await HopCredentials.clearApiKey();
        setState({ supported: true, loaded: true, ...status });
      }
    } catch {
      setError('Could not clear the stored key.');
    } finally {
      setBusy(false);
    }
  }, []);

  return { ...state, busy, error, save, clear, refresh };
}
