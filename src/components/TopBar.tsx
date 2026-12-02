import {
  characterStateMeta,
  type CharacterState,
} from '../character/states';

interface TopBarProps {
  readonly state: CharacterState;
  readonly isFullscreen: boolean;
  readonly fullscreenSupported: boolean;
  readonly onToggleFullscreen: () => void;
  readonly onOpenSettings: () => void;
}

function SettingsIcon() {
  return (
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
      <circle
        cx="10"
        cy="10"
        r="2.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path
        d="M10 2.6v2M10 15.4v2M2.6 10h2M15.4 10h2M4.8 4.8l1.4 1.4M13.8 13.8l1.4 1.4M15.2 4.8l-1.4 1.4M6.2 13.8l-1.4 1.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function FullscreenIcon({ active }: { active: boolean }) {
  return active ? (
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
      <path
        d="M7.5 3.5v3h-3M12.5 3.5v3h3M7.5 16.5v-3h-3M12.5 16.5v-3h3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ) : (
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
      <path
        d="M3.5 7.5v-4h4M16.5 7.5v-4h-4M3.5 12.5v4h4M16.5 12.5v4h-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TopBar({
  state,
  isFullscreen,
  fullscreenSupported,
  onToggleFullscreen,
  onOpenSettings,
}: TopBarProps) {
  const meta = characterStateMeta[state];

  return (
    <header className="topbar">
      <div className="wordmark" aria-label="Hop">
        hop<span aria-hidden="true">.</span>
      </div>

      <div className="topbar__controls">
        <div className="status" data-testid="status">
          <span className="status__dot" aria-hidden="true" />
          <span data-testid="status-label">{meta.label}</span>
        </div>

        <button
          type="button"
          className="icon-button"
          onClick={onOpenSettings}
          aria-label="Open settings"
          title="Settings"
          data-testid="open-settings"
        >
          <SettingsIcon />
        </button>

        {fullscreenSupported ? (
          <button
            type="button"
            className="icon-button"
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit fullscreen (F)' : 'Enter fullscreen (F)'}
            data-testid="fullscreen-toggle"
          >
            <FullscreenIcon active={isFullscreen} />
          </button>
        ) : null}
      </div>
    </header>
  );
}
