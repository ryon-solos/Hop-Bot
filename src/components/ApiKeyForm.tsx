import { useEffect, useState } from 'react';

interface ApiKeyFormProps {
  readonly supported: boolean;
  readonly configured: boolean;
  readonly secure: boolean;
  readonly busy: boolean;
  readonly error: string | null;
  readonly onSave: (key: string) => Promise<unknown>;
  readonly onClear: () => void;
}

export function ApiKeyForm({
  supported,
  configured,
  secure,
  busy,
  error,
  onSave,
  onClear,
}: ApiKeyFormProps) {
  const [key, setKey] = useState('');
  const [saved, setSaved] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!configured) setSaved(false);
  }, [configured]);

  if (!supported) {
    return (
      <div className="keyform keyform--note">
        <p>
          The browser preview has no secure key store. Add{' '}
          <code>GEMINI_API_KEY</code> to <code>.env.local</code> and restart the
          dev server. The desktop app can store a key in your OS keyring.
        </p>
      </div>
    );
  }

  const submit = async () => {
    const trimmed = key.trim();
    if (!trimmed) return;
    setLocalError(null);
    try {
      await onSave(trimmed);
      setKey('');
      setSaved(true);
    } catch {
      // The parent surfaces the detailed error.
    }
  };

  return (
    <div className="keyform">
      <div className="keyform__status" data-configured={configured}>
        <span className="keyform__dot" aria-hidden="true" />
        <span>
          {configured
            ? secure
              ? 'Key stored in the OS keyring'
              : 'Key stored with owner-only permissions'
            : 'No Gemini key configured'}
        </span>
      </div>

      <label className="keyform__field">
        <span>{configured ? 'Replace key' : 'Gemini API key'}</span>
        <input
          type="password"
          value={key}
          onChange={(event) => {
            setKey(event.target.value);
            setSaved(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void submit();
            }
          }}
          placeholder={configured ? 'Paste a new key' : 'AIza…'}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          data-testid="api-key-input"
        />
      </label>

      <div className="keyform__actions">
        <button
          type="button"
          className="button button--primary"
          onClick={() => void submit()}
          disabled={busy || key.trim().length === 0}
          data-testid="save-api-key"
        >
          {busy ? 'Saving…' : configured ? 'Replace key' : 'Save key'}
        </button>

        {configured ? (
          <button
            type="button"
            className="button button--quiet"
            onClick={onClear}
            disabled={busy}
          >
            Remove
          </button>
        ) : null}

        <a
          className="keyform__link"
          href="https://aistudio.google.com/apikey"
          target="_blank"
          rel="noreferrer"
        >
          Get a key
        </a>
      </div>

      {saved ? (
        <p className="keyform__saved" role="status">
          Saved. Hop is ready when you are.
        </p>
      ) : null}
      {error || localError ? (
        <p className="keyform__error" role="alert">
          {error ?? localError}
        </p>
      ) : null}
      <p className="keyform__hint">
        The key stays on this device and is never written into the app bundle.
      </p>
    </div>
  );
}
