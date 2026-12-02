import { describe, expect, it, vi } from 'vitest';
import { createEphemeralToken } from '../../shared/live-token';

describe('ephemeral token broker', () => {
  it('exchanges the API key for a single-use token without leaking the key', async () => {
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(
        JSON.stringify({
          name: 'auth_tokens/short-lived',
          expireTime: '2026-12-02T20:00:00Z',
        }),
        { status: 200 },
      ),
    );

    const result = await createEphemeralToken('  secret-key  ', {
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: () => Date.parse('2026-12-02T19:00:00Z'),
      totalMinutes: 30,
      sessionMinutes: 2,
    });

    expect(result).toEqual({
      token: 'auth_tokens/short-lived',
      expiresAt: '2026-12-02T20:00:00Z',
    });

    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/auth_tokens',
    );
    const headers = init?.headers as Record<string, string>;
    expect(headers['x-goog-api-key']).toBe('secret-key');
    const body = JSON.parse(String(init?.body)) as {
      uses: number;
      expireTime: string;
      newSessionExpireTime: string;
    };
    expect(body.uses).toBe(1);
    expect(body.expireTime).toBe('2026-12-02T19:30:00.000Z');
    expect(body.newSessionExpireTime).toBe('2026-12-02T19:02:00.000Z');
  });

  it('rejects empty keys and failed requests', async () => {
    await expect(createEphemeralToken('  ')).rejects.toThrow('empty');

    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response('API key not valid', { status: 400 }),
    );
    await expect(
      createEphemeralToken('bad-key', {
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toThrow('400');
  });

  it('rejects malformed responses', async () => {
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify({}), { status: 200 }),
    );
    await expect(
      createEphemeralToken('key', {
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toThrow('token name');
  });
});
