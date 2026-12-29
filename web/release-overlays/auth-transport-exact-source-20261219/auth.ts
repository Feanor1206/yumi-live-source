import { serviceBase } from './config';
import { AuthDeadlineError, withAuthCookieDeadline } from './auth-cookie-deadline';

export const unauthenticatedEvent = 'bislama:unauthenticated';

export class ApiNetworkError extends Error {
  constructor(cause: unknown) {
    super('Unable to reach the API', { cause });
  }
}

export class AuthRefreshError extends Error {
  constructor(readonly status: number) {
    super(`Authentication refresh failed (${status})`);
  }
}

async function fetchBrowser(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch (error) {
    if (error instanceof TypeError) throw new ApiNetworkError(error);
    throw error;
  }
}

let accessToken: string | null = null;
let generation = 0;
let refreshFlight: { generation: number; promise: Promise<string | null> } | undefined;

export function getAccessToken() { return accessToken; }

export function setAccessToken(token: string | null) {
  generation += 1;
  accessToken = token;
}

// Refresh tokens rotate on use. Serialize all cookie writes across same-origin tabs,
// reading the HttpOnly cookie only at dispatch. Never retry a rejected callback.
async function withCookieDeadline<T>(work: (signal: AbortSignal) => Promise<T>, signal?: AbortSignal): Promise<T> {
  const locks = typeof window !== 'undefined' ? window.navigator.locks : undefined;
  try {
    return await withAuthCookieDeadline(work, { signal, locks: locks ?? null });
  } catch (error) {
    if (error instanceof AuthDeadlineError) throw new ApiNetworkError(error);
    throw error;
  }
}

function listenForLogout() {
  if (typeof window === 'undefined' || !window.BroadcastChannel) return;
  try {
    const channel = new BroadcastChannel('yumi:auth-events:v1');
    channel.onmessage = ({ data }) => {
      if (data !== 'logout') return;
      setAccessToken(null);
      window.dispatchEvent(new Event(unauthenticatedEvent));
    };
    return channel;
  } catch { return; } // Storage partition policies can disable tab notifications.
}
const sessionEvents = listenForLogout();

export function refreshAccessToken(): Promise<string | null> {
  if (refreshFlight?.generation === generation) return refreshFlight.promise;
  const startedGeneration = generation;
  const promise = withCookieDeadline(async (signal) => {
    if (generation !== startedGeneration) return null;
    const response = await fetchBrowser(`${serviceBase('identity')}/v1/auth/refresh`, { method: 'POST', credentials: 'include', signal });
    if (generation !== startedGeneration) return null;
    if (response.status === 401 || response.status === 403) {
      accessToken = null;
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(unauthenticatedEvent));
      return null;
    }
    if (!response.ok) throw new AuthRefreshError(response.status);
    const data: unknown = await response.json();
    if (typeof data !== 'object' || data === null || !('access_token' in data) || typeof data.access_token !== 'string') {
      throw new Error('Invalid authentication response');
    }
    if (generation !== startedGeneration) return null;
    accessToken = data.access_token;
    return accessToken;
  }).finally(() => {
    if (refreshFlight?.generation === startedGeneration) refreshFlight = undefined;
  });
  refreshFlight = { generation: startedGeneration, promise };
  return promise;
}

export async function browserFetch(request: Request): Promise<Response> {
  const path = new URL(request.url).pathname;
  const logout = request.method === 'POST' && path === '/api/identity/v1/auth/logout';
  const changesCookie = logout || (request.method === 'POST' && path === '/api/identity/v1/auth/login')
    || (request.method === 'PUT' && path === '/api/identity/v1/me/password');
  if (!changesCookie) return fetchBrowser(request);
  const startedGeneration = generation;
  return withCookieDeadline(async (signal) => {
    if (generation !== startedGeneration) throw new DOMException('Session changed', 'AbortError');
    const response = await fetchBrowser(request, { signal });
    // Identity mutation responses are small. Bound body delivery without consuming the caller response.
    await response.clone().arrayBuffer();
    if (logout && response.ok) {
      setAccessToken(null);
      sessionEvents?.postMessage('logout');
    }
    return response;
  }, request.signal);
}

function bearer(request: Request, token: string) {
  const headers = new Headers(request.headers);
  headers.set('Authorization', `Bearer ${token}`);
  return new Request(request, { headers });
}

export async function fetchWithAuth(request: Request): Promise<Response> {
  const token = accessToken;
  const requestGeneration = generation;
  if (!token) return browserFetch(request);
  const retry = request.clone();
  const response = await browserFetch(bearer(request, token));
  if (response.status !== 401 || generation !== requestGeneration) return response;
  const renewed = accessToken === token ? await refreshAccessToken() : accessToken;
  return renewed && generation === requestGeneration ? browserFetch(bearer(retry, renewed)) : response;
}
