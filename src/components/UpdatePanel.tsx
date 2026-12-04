import type { DownloadProgress, UpdateStatus } from '../../shared/updates';

interface UpdatePanelProps {
  readonly supported: boolean;
  readonly version: string;
  readonly status: UpdateStatus | null;
  readonly checking: boolean;
  readonly installing: boolean;
  readonly progress: DownloadProgress | null;
  readonly message: string | null;
  readonly onCheck: () => void;
  readonly onInstall: () => void;
  readonly onOpenReleases: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return 'unknown size';
  const mb = bytes / (1024 * 1024);
  return `${mb >= 10 ? Math.round(mb) : mb.toFixed(1)} MB`;
}

function percent(progress: DownloadProgress): number {
  if (progress.total <= 0) return 0;
  return Math.min(100, Math.round((progress.received / progress.total) * 100));
}

export function UpdatePanel({
  supported,
  version,
  status,
  checking,
  installing,
  progress,
  message,
  onCheck,
  onInstall,
  onOpenReleases,
}: UpdatePanelProps) {
  if (!supported) {
    return (
      <div className="updates updates--quiet">
        <p>
          Hop updates itself in the desktop and Android builds. In the browser
          preview, rebuild from source or visit the releases page.
        </p>
        <button
          type="button"
          className="button button--quiet"
          onClick={onOpenReleases}
        >
          Releases
        </button>
      </div>
    );
  }

  const pendingPercent = progress ? percent(progress) : 0;

  return (
    <div className="updates" data-testid="update-panel">
      <div className="updates__row">
        <span className="updates__version">
          Installed <strong>v{version}</strong>
        </span>
        <button
          type="button"
          className="button button--quiet"
          onClick={onCheck}
          disabled={checking || installing}
          data-testid="check-updates"
        >
          {checking ? 'Checking…' : 'Check for updates'}
        </button>
      </div>

      {installing ? (
        <div className="updates__progress" role="status">
          <div className="updates__bar" aria-hidden="true">
            <span style={{ width: `${pendingPercent}%` }} />
          </div>
          <span>
            {progress && progress.total > 0
              ? `Downloading update — ${pendingPercent}%`
              : 'Preparing update…'}
          </span>
        </div>
      ) : null}

      {status?.kind === 'current' ? (
        <p className="updates__ok" role="status">
          Hop is up to date.
        </p>
      ) : null}

      {status?.kind === 'available' ? (
        <div className="updates__available" data-testid="update-available">
          <div className="updates__head">
            <strong>Hop {status.version} is ready</strong>
            {status.size ? (
              <span className="updates__size">{formatBytes(status.size)}</span>
            ) : null}
          </div>
          {status.notes ? <p>{status.notes}</p> : null}
          <div className="updates__actions">
            {status.canAutoInstall ? (
              <button
                type="button"
                className="button button--primary"
                onClick={onInstall}
                disabled={installing}
                data-testid="install-update"
              >
                Update and restart
              </button>
            ) : (
              <span className="updates__manual">
                Download it from the releases page to update this build.
              </span>
            )}
            <button
              type="button"
              className="button button--quiet"
              onClick={onOpenReleases}
            >
              Release notes
            </button>
          </div>
        </div>
      ) : null}

      {status?.kind === 'unsupported' ? (
        <p className="updates__note">{status.message}</p>
      ) : null}

      {status?.kind === 'error' ? (
        <p className="updates__error" role="alert">
          {status.message}
        </p>
      ) : null}

      {message ? (
        <p className="updates__note" role="status">
          {message}
        </p>
      ) : null}

      <p className="updates__hint">
        Downloads are checked against the SHA-256 published in Hop&apos;s signed
        release manifest before anything is replaced.
      </p>
    </div>
  );
}
