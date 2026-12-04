import { useCallback, useEffect, useState } from 'react';
import type { DownloadProgress, UpdateStatus } from '../../shared/updates';

type UpdaterKind = 'unsupported' | 'electron' | 'android';

export function useUpdater() {
  const [kind, setKind] = useState<UpdaterKind>('unsupported');
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (window.hop?.checkForUpdates && window.hop?.installUpdate) {
      setKind('electron');
      return;
    }
    void (async () => {
      const { isAndroidApp } = await import('../native/hopNative');
      if (!cancelled) setKind(isAndroidApp ? 'android' : 'unsupported');
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!window.hop?.onUpdateProgress) return;
    return window.hop.onUpdateProgress((next) => {
      setProgress(next);
      setInstalling(true);
    });
  }, []);

  const check = useCallback(async () => {
    setChecking(true);
    setMessage(null);
    try {
      if (kind === 'electron' && window.hop?.checkForUpdates) {
        setStatus(await window.hop.checkForUpdates());
        return;
      }
      if (kind === 'android') {
        const { checkNativeUpdates } = await import('../native/hopNative');
        setStatus(await checkNativeUpdates(__APP_VERSION__));
        return;
      }
    } catch {
      setStatus({
        kind: 'error',
        message: 'The update check failed unexpectedly.',
      });
    } finally {
      setChecking(false);
    }
  }, [kind]);

  const install = useCallback(async () => {
    setInstalling(true);
    setProgress(null);
    setMessage(null);
    try {
      if (kind === 'electron' && window.hop?.installUpdate) {
        const result = await window.hop.installUpdate();
        setMessage(result.message);
        return;
      }
      if (kind === 'android' && status?.kind === 'available') {
        const { HopUpdater } = await import('../native/hopNative');
        const result = await HopUpdater.install({
          url: status.url,
          sha256: status.sha256,
          version: status.version,
        });
        if (result.needsPermission) {
          await HopUpdater.openInstallSettings();
        }
        setMessage(result.message);
        return;
      }
      setMessage('Check for updates before installing.');
    } catch {
      setMessage('The update could not be installed.');
    } finally {
      setInstalling(false);
    }
  }, [kind, status]);

  const openReleases = useCallback(() => {
    if (window.hop?.openReleases) {
      void window.hop.openReleases();
      return;
    }
    window.open(
      'https://github.com/ryon-solos/Hop-Bot/releases/latest',
      '_blank',
      'noreferrer',
    );
  }, []);

  return {
    supported: kind !== 'unsupported',
    status,
    checking,
    installing,
    progress,
    message,
    check,
    install,
    openReleases,
  };
}
