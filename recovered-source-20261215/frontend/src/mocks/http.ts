import { HttpResponse } from 'msw';
import { mockState, type MockState } from './state';
import type { components } from '@/api/generated/identity';

type User = components['schemas']['User'];
type Role = User['roles'][number];

export const adminRoles = ['admin'] as const satisfies readonly Role[];
export const authorRoles = ['admin', 'native_speaker'] as const satisfies readonly Role[];
export const reviewerRoles = ['admin', 'reviewer'] as const satisfies readonly Role[];
export const editorRoles = ['admin', 'native_speaker', 'reviewer'] as const satisfies readonly Role[];

export const api = (service: string, path: string) => `*/api/${service}${path}`;

export function normal(text: string) {
  return text.trim().normalize('NFC').toLowerCase();
}

export async function readJson<T>(request: Request): Promise<T> {
  return await request.json() as T;
}

export function paginate<T>(request: Request, items: readonly T[], defaultLimit = 20) {
  const query = new URL(request.url).searchParams;
  const rawStart = Number(query.get('cursor') ?? 0);
  const rawLimit = Number(query.get('limit') ?? defaultLimit);
  const start = Number.isFinite(rawStart) ? Math.max(0, Math.trunc(rawStart)) : 0;
  const limit = Number.isFinite(rawLimit) ? Math.min(100, Math.max(1, Math.trunc(rawLimit))) : defaultLimit;
  return {
    items: items.slice(start, start + limit),
    next_cursor: start + limit < items.length ? String(start + limit) : null,
  };
}

export function problem(status: number, code: string, errors?: { field: string; message: string }[]) {
  return HttpResponse.json({ type: 'about:blank', title: code, status, code, errors }, { status, headers: { 'Content-Type': 'application/problem+json' } });
}

export function token(id: string) { return `mock-${id}`; }

export function currentUser(state: MockState, request?: Request) {
  const id = state.activeUser;
  if (request && (!id || request.headers.get('Authorization') !== `Bearer ${token(id)}`)) return undefined;
  return state.accounts.find((account) => account.user.id === id)?.user;
}

export function authHandler(run: (user: User, state: MockState) => Response | Promise<Response>, request: Request, roles?: readonly Role[]) {
  const state = mockState();
  const user = currentUser(state, request);
  if (!user) return problem(401, 'UNAUTHENTICATED');
  if (roles && !roles.some((role) => user.roles.includes(role))) return problem(403, 'FORBIDDEN');
  return run(user, state);
}
