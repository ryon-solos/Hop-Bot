const AUTH_TOKENS_URL =
  'https://generativelanguage.googleapis.com/v1beta/auth_tokens';

export interface EphemeralToken {
  readonly token: string;
  readonly expiresAt: string;
}

export interface CreateTokenOptions {
  readonly fetchImpl?: typeof fetch;
  readonly now?: () => number;
  readonly sessionMinutes?: number;
  readonly totalMinutes?: number;
}

interface AuthTokenResponse {
  readonly name?: string;
  readonly expireTime?: string;
}

/**
 * Exchanges a long-lived Gemini API key for a single-use Live API token. This
 * runs only in a trusted process (Electron main or the Vite dev server); the
 * API key must never be sent to the renderer.
 */
export async function createEphemeralToken(
  apiKey: string,
  options: CreateTokenOptions = {},
): Promise<EphemeralToken> {
  const key = apiKey.trim();
  if (!key) throw new Error('Gemini API key is empty');

  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? Date.now;
  const totalMinutes = options.totalMinutes ?? 30;
  const sessionMinutes = options.sessionMinutes ?? 2;
  const issuedAt = now();

  const response = await fetchImpl(AUTH_TOKENS_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-goog-api-key': key,
    },
    body: JSON.stringify({
      uses: 1,
      expireTime: new Date(issuedAt + totalMinutes * 60_000).toISOString(),
      newSessionExpireTime: new Date(
        issuedAt + sessionMinutes * 60_000,
      ).toISOString(),
    }),
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    const detail = await safeErrorText(response);
    throw new Error(
      `Gemini token request failed (${response.status})${detail ? `: ${detail}` : ''}`,
    );
  }

  const payload = (await response.json()) as AuthTokenResponse;
  if (!payload.name) {
    throw new Error('Gemini token response did not include a token name');
  }

  return {
    token: payload.name,
    expiresAt:
      payload.expireTime ??
      new Date(issuedAt + totalMinutes * 60_000).toISOString(),
  };
}

async function safeErrorText(response: Response): Promise<string> {
  try {
    const text = (await response.text()).slice(0, 300);
    return text.replace(/\s+/g, ' ').trim();
  } catch {
    return '';
  }
}
