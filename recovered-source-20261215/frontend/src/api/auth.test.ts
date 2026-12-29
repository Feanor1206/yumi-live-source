// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchWithAuth, getAccessToken, refreshAccessToken, setAccessToken, unauthenticatedEvent } from './auth';

afterEach(() => {
  setAccessToken(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('authenticated fetch', () => {
  it('coalesces simultaneous unauthorized requests and replays each body once', async () => {
    setAccessToken('expired');
    const seen: string[] = [];
    const fetch = vi.fn(async (input: Request | string) => {
      if (typeof input === 'string') return Response.json({ access_token: 'renewed' });
      seen.push(await input.text());
      return new Response(null, { status: input.headers.get('Authorization') === 'Bearer renewed' ? 200 : 401 });
    });
    vi.stubGlobal('fetch', fetch);
    const responses = await Promise.all(['alpha', 'beta'].map((body) => (
      fetchWithAuth(new Request('https://example.test/api/session/v1/sessions', { method: 'POST', body }))
    )));
    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(fetch.mock.calls.filter(([input]) => typeof input === 'string')).toHaveLength(1);
    expect(seen.sort()).toEqual(['alpha', 'alpha', 'beta', 'beta']);
  });

  it('coalesces simultaneous direct refresh calls and dispatches unauthenticated on 401', async () => {
    const events: string[] = [];
    const listener = () => events.push(unauthenticatedEvent);
    window.addEventListener(unauthenticatedEvent, listener);
    try {
      const fetch = vi.fn(async () => new Response(null, { status: 401 }));
      vi.stubGlobal('fetch', fetch);
      const results = await Promise.all([refreshAccessToken(), refreshAccessToken()]);
      expect(results).toEqual([null, null]);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(events).toEqual([unauthenticatedEvent]);
    } finally {
      window.removeEventListener(unauthenticatedEvent, listener);
    }
  });

  it('ignores stale refresh completions after setAccessToken changes generation', async () => {
    let resolveRefresh!: (value: Response) => void;
    const fetch = vi.fn(() => new Promise<Response>((resolve) => { resolveRefresh = resolve; }));
    vi.stubGlobal('fetch', fetch);
    const pending = refreshAccessToken();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    setAccessToken('fresh-login-token');
    resolveRefresh(Response.json({ access_token: 'stale-token' }));
    expect(await pending).toBeNull();
    expect(getAccessToken()).toBe('fresh-login-token');
  });

  it('returns the original unauthorized response when refresh fails and allows retrying after 503', async () => {
    setAccessToken('expired');
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ access_token: 'recovered' }));
    vi.stubGlobal('fetch', fetch);
    await expect(fetchWithAuth(new Request('https://example.test/api/identity/v1/me'))).rejects.toThrow('503');
    expect(await refreshAccessToken()).toBe('recovered');

    setAccessToken('expired-again');
    const failFetch = vi.fn(async () => new Response(null, { status: 401 }));
    vi.stubGlobal('fetch', failFetch);
    const response = await fetchWithAuth(new Request('https://example.test/api/identity/v1/me'));
    expect(response.status).toBe(401);
    expect(failFetch).toHaveBeenCalledTimes(2);
  });
});
