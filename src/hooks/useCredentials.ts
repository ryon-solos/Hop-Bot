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
    if (!window.hop?.getCredentialStatus) {
      setState(unsupported);
      return;
    }
    try {
      const status = await window.hop.getCredentialStatus();
      setState({ supported: true, loaded: true, ...status });
    } catch {
      setState({ supported: true, loaded: true, configured: false, secure: false });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const save = useCallback(async (key: string) => {
    if (!window.hop?.setCredential) {
      throw new Error(
        'Saving a key requires the desktop app. In the browser preview, use .env.local.',
      );
    }
    setBusy(true);
    setError(null);
    try {
      const status = await window.hop.setCredential(key);
      setState({ supported: true, loaded: true, ...status });
      return status;
    } catch (caught) {
      const message =
        caught instanceof Error
          ? caught.message.replace(/^Error invoking remote method '[^']+': Error: /, '')
          : 'Could not save the API key.';
      setError(message);
      throw caught;
    } finally {
      setBusy(false);
    }
  }, []);

  const clear = useCallback(async () => {
    if (!window.hop?.clearCredential) return;
    setBusy(true);
    setError(null);
    try {
      const status = await window.hop.clearCredential();
      setState({ supported: true, loaded: true, ...status });
    } catch {
      setError('Could not clear the stored key.');
    } finally {
      setBusy(false);
    }
  }, []);

  return { ...state, busy, error, save, clear, refresh };
}
