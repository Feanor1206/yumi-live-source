import { serviceBase } from './config';
import { startMocks } from '@/mocks/start';

export const unauthenticatedEvent = 'bislama:unauthenticated';

let accessToken: string | null = null;
let generation = 0;
let refreshFlight: { generation: number; promise: Promise<string | null> } | undefined;

export function getAccessToken() { return accessToken; }

export function setAccessToken(token: string | null) {
  generation += 1;
  accessToken = token;
}

export function refreshAccessToken(): Promise<string | null> {
  if (refreshFlight?.generation === generation) return refreshFlight.promise;
  const startedGeneration = generation;
  const promise = (async () => {
    await startMocks();
    const response = await fetch(`${serviceBase('identity')}/v1/auth/refresh`, { method: 'POST', credentials: 'include' });
    if (generation !== startedGeneration) return null;
    if (response.status === 401 || response.status === 403) {
      accessToken = null;
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(unauthenticatedEvent));
      return null;
    }
    if (!response.ok) throw new Error(`Authentication refresh failed (${response.status})`);
    const data: unknown = await response.json();
    if (typeof data !== 'object' || data === null || !('access_token' in data) || typeof data.access_token !== 'string') {
      throw new Error('Invalid authentication response');
    }
    if (generation !== startedGeneration) return null;
    accessToken = data.access_token;
    return accessToken;
  })().finally(() => {
    if (refreshFlight?.generation === startedGeneration) refreshFlight = undefined;
  });
  refreshFlight = { generation: startedGeneration, promise };
  return promise;
}

export async function browserFetch(request: Request): Promise<Response> {
  await startMocks();
  return fetch(request);
}

function bearer(request: Request, token: string) {
  const headers = new Headers(request.headers);
  headers.set('Authorization', `Bearer ${token}`);
  return new Request(request, { headers });
}

export async function fetchWithAuth(request: Request): Promise<Response> {
  await startMocks();
  const token = accessToken;
  const requestGeneration = generation;
  if (!token) return fetch(request);
  const retry = request.clone();
  const response = await fetch(bearer(request, token));
  if (response.status !== 401 || generation !== requestGeneration) return response;
  const renewed = accessToken === token ? await refreshAccessToken() : accessToken;
  return renewed && generation === requestGeneration ? fetch(bearer(retry, renewed)) : response;
}
