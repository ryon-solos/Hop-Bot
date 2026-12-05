import type { CSSProperties } from 'react';
import type { CharacterState } from '../character/states';

interface SessionControlsProps {
  readonly state: CharacterState;
  readonly connected: boolean;
  readonly muted: boolean;
  readonly level: number;
  readonly error: string | null;
  readonly notice: string | null;
  readonly onStart: () => void;
  readonly onStop: () => void;
  readonly onToggleMute: () => void;
  readonly onDismissError: () => void;
  readonly onDismissNotice: () => void;
}

type MeterStyle = CSSProperties & {
  '--mic-level': string;
};

function MicIcon({ off }: { off?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect
        x="8.5"
        y="3"
        width="7"
        height="11"
        rx="3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {off ? (
        <path
          d="M4 4 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      ) : null}
    </svg>
  );
}

function EndIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
      <path
        d="M4 14.5c4.8-4.7 11.2-4.7 16 0l-2.4 2.6c-.9.9-2.2 1.1-3.3.4l-1.7-1.1a2 2 0 0 1-.9-1.7v-1a11.4 11.4 0 0 0-3.4 0v1a2 2 0 0 1-.9 1.7l-1.7 1.1c-1.1.7-2.4.5-3.3-.4Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function SessionControls({
  state,
  connected,
  muted,
  level,
  error,
  notice,
  onStart,
  onStop,
  onToggleMute,
  onDismissError,
  onDismissNotice,
}: SessionControlsProps) {
  const connecting = state === 'connecting';
  const meterStyle: MeterStyle = {
    '--mic-level': String(Math.min(1, level * 6)),
  };
  const meterLabel = muted ? 'Microphone muted' : 'Microphone live';

  return (
    <section className="dock" data-testid="session-controls">
      {error ? (
        <div className="dock__error" role="alert" data-testid="session-error">
          <p>{error}</p>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      ) : null}

      {notice ? (
        <div className="dock__notice" role="status" data-testid="session-notice">
          <p>{notice}</p>
          <button
            type="button"
            onClick={onDismissNotice}
            aria-label="Dismiss notice"
          >
            ×
          </button>
        </div>
      ) : null}

      {connected ? (
        <div className="dock__live" style={meterStyle}>
          <button
            type="button"
            className="dock__mic"
            data-muted={muted}
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
            aria-pressed={muted}
            title={muted ? 'Unmute (M)' : 'Mute (M)'}
            data-testid="mic-toggle"
          >
            <MicIcon off={muted} />
          </button>

          <span className="dock__meter" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((bar) => (
              <i key={bar} />
            ))}
          </span>

          <div className="dock__readout" aria-live="polite">
            <span className="dock__live-dot" aria-hidden="true" />
            <span data-testid="dock-label">
              {muted ? 'Mic off' : meterLabel}
            </span>
          </div>

          <button
            type="button"
            className="dock__end"
            onClick={onStop}
            aria-label="End conversation"
            title="End conversation"
            data-testid="end-session"
          >
            <EndIcon />
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="dock__start"
          onClick={onStart}
          disabled={connecting}
          data-testid="start-session"
        >
          <span className="dock__start-icon">
            <MicIcon />
          </span>
          <span>{connecting ? 'Connecting…' : 'Start talking'}</span>
          <span className="dock__start-hint" aria-hidden="true">
            {connecting ? 'live' : 'voice'}
          </span>
        </button>
      )}
    </section>
  );
}
