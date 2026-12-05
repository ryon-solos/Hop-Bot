import type { RefObject } from 'react';
import type { CameraStatus } from '../hooks/useCamera';

interface CameraDockProps {
  readonly enabled: boolean;
  readonly status: CameraStatus;
  readonly error: string | null;
  readonly videoRef: RefObject<HTMLVideoElement | null>;
  readonly onToggle: () => void;
}

export function CameraDock({
  enabled,
  status,
  error,
  videoRef,
  onToggle,
}: CameraDockProps) {
  if (!enabled) {
    return (
      <div className="camera">
        <button
          type="button"
          className="camera__launch"
          onClick={onToggle}
          aria-label="Turn camera on"
          title="Let Hop see you"
          data-testid="camera-toggle"
        >
          <CameraIcon />
          <span>Camera</span>
        </button>
      </div>
    );
  }

  return (
    <div className="camera">
      <div
        className="camera__panel"
        data-status={status}
        data-testid="camera-preview"
      >
        <video
          ref={videoRef}
          className="camera__video"
          muted
          playsInline
          aria-label="Camera preview"
        />
        <span className="camera__badge" data-live={status === 'live'}>
          <span className="camera__dot" aria-hidden="true" />
          {status === 'live' ? 'LIVE' : status === 'starting' ? 'STARTING' : 'OFF'}
        </span>
        {status === 'error' ? (
          <p className="camera__message" role="status">
            {error ?? 'The camera could not start.'}
          </p>
        ) : null}
        <button
          type="button"
          className="camera__close"
          onClick={onToggle}
          aria-label="Turn camera off"
          title="Turn camera off"
          data-testid="camera-toggle"
        >
          <CameraOffIcon />
        </button>
      </div>
    </div>
  );
}

function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" aria-hidden="true">
      <path
        d="M4.5 8.5h3l1.4-2.2h6.2l1.4 2.2h3A1.5 1.5 0 0 1 21 10v7.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5V10a1.5 1.5 0 0 1 1.5-1.5Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="13" r="3.1" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function CameraOffIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">
      <path
        d="M4.5 8.5h3l1.4-2.2h6.2l1.4 2.2h3A1.5 1.5 0 0 1 21 10v7.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5V10a1.5 1.5 0 0 1 1.5-1.5Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="m4 4 16 16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
