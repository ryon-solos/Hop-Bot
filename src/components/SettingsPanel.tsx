import { useState } from 'react';
import {
  HISTORY_LIMIT,
  type HistoryTurn,
  type HopSettings,
} from '../settings/storage';
import { ApiKeyForm } from './ApiKeyForm';
import { UpdatePanel } from './UpdatePanel';
import { platformLabel } from '../platform';

interface SettingsPanelProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly version: string;
  readonly credentials: {
    readonly supported: boolean;
    readonly configured: boolean;
    readonly secure: boolean;
    readonly busy: boolean;
    readonly error: string | null;
  };
  readonly onSaveKey: (key: string) => Promise<unknown>;
  readonly onClearKey: () => void;
  readonly settings: HopSettings;
  readonly onSettingsChange: (settings: HopSettings) => void;
  readonly history: readonly HistoryTurn[];
  readonly onClearHistory: () => void;
  readonly updates: {
    readonly supported: boolean;
    readonly status: import('../../shared/updates').UpdateStatus | null;
    readonly checking: boolean;
    readonly installing: boolean;
    readonly progress: import('../../shared/updates').DownloadProgress | null;
    readonly message: string | null;
  };
  readonly onCheckUpdates: () => void;
  readonly onInstallUpdate: () => void;
  readonly onOpenReleases: () => void;
}

function Switch({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="switch">
      <span className="switch__text">
        <strong>{label}</strong>
        <span>{description}</span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="switch__track" aria-hidden="true">
        <span />
      </span>
    </label>
  );
}

export function SettingsPanel({
  open,
  onClose,
  version,
  credentials,
  onSaveKey,
  onClearKey,
  settings,
  onSettingsChange,
  history,
  onClearHistory,
  updates,
  onCheckUpdates,
  onInstallUpdate,
  onOpenReleases,
}: SettingsPanelProps) {
  const [confirmClear, setConfirmClear] = useState(false);

  if (!open) return null;

  return (
    <div className="settings" data-testid="settings-panel">
      <button
        type="button"
        className="settings__backdrop"
        onClick={onClose}
        aria-label="Close settings"
      />
      <section
        className="settings__sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
      >
        <header className="settings__header">
          <div>
            <span className="settings__eyebrow">Configuration</span>
            <h2 id="settings-title">Settings</h2>
          </div>
          <button
            type="button"
            className="settings__close"
            onClick={onClose}
            aria-label="Close settings"
            data-testid="close-settings"
            autoFocus
          >
            ×
          </button>
        </header>

        <div className="settings__body">
          <section className="settings__section">
            <h3>Voice</h3>
            <p className="settings__lead">
              Hop connects directly to Gemini Live with a short-lived token.
              Your long-lived key never reaches the page.
            </p>
            <ApiKeyForm
              supported={credentials.supported}
              configured={credentials.configured}
              secure={credentials.secure}
              busy={credentials.busy}
              error={credentials.error}
              onSave={onSaveKey}
              onClear={onClearKey}
            />
          </section>

          <section className="settings__section">
            <h3>Presence</h3>
            <div className="settings__switches">
              <Switch
                label="Idle thoughts"
                description="Let Hop speak up after a quiet stretch."
                checked={settings.idleSpeech}
                onChange={(idleSpeech) =>
                  onSettingsChange({ ...settings, idleSpeech })
                }
              />
              <Switch
                label="Keep history"
                description="Store recent turns on this device only."
                checked={settings.saveHistory}
                onChange={(saveHistory) =>
                  onSettingsChange({ ...settings, saveHistory })
                }
              />
            </div>
          </section>

          <section className="settings__section">
            <div className="settings__section-head">
              <h3>Memory</h3>
              <span>{history.length}/{HISTORY_LIMIT}</span>
            </div>

            {history.length === 0 ? (
              <p className="settings__empty">
                Nothing remembered yet. Conversations stay on this device and
                disappear when you clear them.
              </p>
            ) : (
              <ol className="memory" data-testid="history-list">
                {history.slice(-14).map((turn) => (
                  <li key={turn.id} data-role={turn.role}>
                    <span className="memory__role">
                      {turn.role === 'user' ? 'You' : 'Hop'}
                    </span>
                    <p>{turn.text}</p>
                  </li>
                ))}
              </ol>
            )}

            {confirmClear ? (
              <div className="settings__confirm">
                <span>Clear all remembered turns?</span>
                <button
                  type="button"
                  className="button button--danger"
                  onClick={() => {
                    onClearHistory();
                    setConfirmClear(false);
                  }}
                  data-testid="confirm-clear-history"
                >
                  Clear
                </button>
                <button
                  type="button"
                  className="button button--quiet"
                  onClick={() => setConfirmClear(false)}
                >
                  Keep
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="button button--quiet"
                onClick={() => setConfirmClear(true)}
                disabled={history.length === 0}
                data-testid="clear-history"
              >
                Clear history
              </button>
            )}
          </section>

          <section className="settings__section">
            <h3>Updates</h3>
            <Switch
              label="Automatic updates"
              description="Download and install new versions without asking."
              checked={settings.autoUpdate}
              onChange={(autoUpdate) =>
                onSettingsChange({ ...settings, autoUpdate })
              }
            />
            <UpdatePanel
              supported={updates.supported}
              version={version}
              status={updates.status}
              checking={updates.checking}
              installing={updates.installing}
              progress={updates.progress}
              message={updates.message}
              onCheck={onCheckUpdates}
              onInstall={onInstallUpdate}
              onOpenReleases={onOpenReleases}
            />
          </section>

          <section className="settings__section settings__section--about">
            <h3>About</h3>
            <dl>
              <div>
                <dt>Version</dt>
                <dd>{version}</dd>
              </div>
              <div>
                <dt>Platform</dt>
                <dd>{platformLabel}</dd>
              </div>
              <div>
                <dt>Model</dt>
                <dd>gemini-3.8-live</dd>
              </div>
              <div>
                <dt>Update channel</dt>
                <dd>Stable</dd>
              </div>
            </dl>
          </section>
        </div>
      </section>
    </div>
  );
}
