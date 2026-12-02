export interface LiveTokenSuccess {
  readonly ok: true;
  readonly token: string;
  readonly expiresAt: string;
}

export interface LiveTokenFailure {
  readonly ok: false;
  readonly code: 'NO_KEY' | 'TOKEN_ERROR' | 'NETWORK';
  readonly message: string;
}

export type LiveTokenResult = LiveTokenSuccess | LiveTokenFailure;

export function tokenFailure(
  code: LiveTokenFailure['code'],
  message: string,
): LiveTokenFailure {
  return { ok: false, code, message };
}

export function describeTokenError(error: unknown): LiveTokenFailure {
  if (error instanceof Error) {
    return tokenFailure(
      'TOKEN_ERROR',
      error.message.slice(0, 400) || 'Could not create a Gemini Live session.',
    );
  }
  return tokenFailure('TOKEN_ERROR', 'Could not create a Gemini Live session.');
}
