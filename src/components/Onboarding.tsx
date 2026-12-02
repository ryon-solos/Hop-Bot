import { ApiKeyForm } from './ApiKeyForm';

interface OnboardingProps {
  readonly supported: boolean;
  readonly configured: boolean;
  readonly secure: boolean;
  readonly busy: boolean;
  readonly error: string | null;
  readonly onSave: (key: string) => Promise<unknown>;
  readonly onClear: () => void;
  readonly onSkip: () => void;
}

export function Onboarding({
  supported,
  configured,
  secure,
  busy,
  error,
  onSave,
  onClear,
  onSkip,
}: OnboardingProps) {
  return (
    <div className="onboarding" data-testid="onboarding">
      <div className="onboarding__card">
        <div className="onboarding__orb" aria-hidden="true">
          <span />
        </div>
        <span className="onboarding__eyebrow">First meeting</span>
        <h2>Give Hop a voice.</h2>
        <p>
          Hop needs a Gemini API key to listen and speak. It stays on this
          device — encrypted in your OS keyring when one is available — and
          never enters the app bundle.
        </p>

        <ApiKeyForm
          supported={supported}
          configured={configured}
          secure={secure}
          busy={busy}
          error={error}
          onSave={onSave}
          onClear={onClear}
        />

        <button
          type="button"
          className="onboarding__skip"
          onClick={onSkip}
          data-testid="skip-onboarding"
        >
          Just looking for now
        </button>
      </div>
    </div>
  );
}
