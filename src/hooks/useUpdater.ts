import { useCallback, useEffect, useRef, useState } from 'react';
import type { DownloadProgress, UpdateStatus } from '../../shared/updates';

type UpdaterKind = 'unsupported' | 'electron' | 'android';
type AvailableUpdate = Extract<UpdateStatus, { kind: 'available' }>;

export function useUpdater(options: { autoUpdate?: boolean } = {}) {
  const autoUpdate = options.autoUpdate ?? false;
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

  const check = useCallback(async (): Promise<UpdateStatus | null> => {
    setChecking(true);
    setMessage(null);
    try {
      if (kind === 'electron' && window.hop?.checkForUpdates) {
        const next = await window.hop.checkForUpdates();
        setStatus(next);
        return next;
      }
      if (kind === 'android') {
        const { checkNativeUpdates } = await import('../native/hopNative');
        const next = await checkNativeUpdates(__APP_VERSION__);
        setStatus(next);
        return next;
      }
      return null;
    } catch {
      const error: UpdateStatus = {
        kind: 'error',
        message: 'The update check failed unexpectedly.',
      };
      setStatus(error);
      return error;
    } finally {
      setChecking(false);
    }
  }, [kind]);

  const install = useCallback(
    async (target?: AvailableUpdate) => {
      const pending =
        target ?? (status?.kind === 'available' ? status : null);
      if (!pending) {
        setMessage('Check for updates before installing.');
        return;
      }

      setInstalling(true);
      setProgress(null);
      setMessage(null);
      try {
        if (kind === 'electron' && window.hop?.installUpdate) {
          const result = await window.hop.installUpdate();
          setMessage(result.message);
          return;
        }
        if (kind === 'android') {
          const { HopUpdater } = await import('../native/hopNative');
          const result = await HopUpdater.install({
            url: pending.url,
            sha256: pending.sha256,
            version: pending.version,
          });
          if (result.needsPermission) {
            await HopUpdater.openInstallSettings();
          }
          setMessage(result.message);
          return;
        }
        setMessage('This build cannot install updates automatically.');
      } catch {
        setMessage('The update could not be installed.');
      } finally {
        setInstalling(false);
      }
    },
    [kind, status],
  );

  const checkRef = useRef(check);
  const installRef = useRef(install);
  checkRef.current = check;
  installRef.current = install;

  useEffect(() => {
    if (!autoUpdate || kind === 'unsupported') return;
    let cancelled = false;

    const run = async () => {
      const next = await checkRef.current();
      if (cancelled || !next) return;
      if (next.kind === 'available' && next.canAutoInstall) {
        await installRef.current(next);
      }
    };

    const first = window.setTimeout(() => void run(), 12_000);
    const repeat = window.setInterval(() => void run(), 6 * 60 * 60_000);
    return () => {
      cancelled = true;
      window.clearTimeout(first);
      window.clearInterval(repeat);
    };
  }, [autoUpdate, kind]);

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
