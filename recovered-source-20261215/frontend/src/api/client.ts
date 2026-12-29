import createClient from 'openapi-fetch';
import type { paths as Identity } from './generated/identity';
import type { paths as Content } from './generated/content';
import type { paths as Session } from './generated/session';
import type { paths as Progress } from './generated/progress';
import type { paths as Learner } from './generated/learner-model';
import type { paths as Speech } from './generated/speech';
import type { paths as Contribution } from './generated/contribution';
import { browserFetch, fetchWithAuth } from './auth';
import { serviceBase } from './config';

export const publicIdentity = createClient<Identity>({ baseUrl: serviceBase('identity'), credentials: 'include', fetch: browserFetch });
export const identity = createClient<Identity>({ baseUrl: serviceBase('identity'), credentials: 'include', fetch: fetchWithAuth });
export const content = createClient<Content>({ baseUrl: serviceBase('content'), credentials: 'include', fetch: fetchWithAuth });
export const sessions = createClient<Session>({ baseUrl: serviceBase('session'), credentials: 'include', fetch: fetchWithAuth });
export const progress = createClient<Progress>({ baseUrl: serviceBase('progress'), credentials: 'include', fetch: fetchWithAuth });
export const learner = createClient<Learner>({ baseUrl: serviceBase('learner'), credentials: 'include', fetch: fetchWithAuth });
export const speech = createClient<Speech>({ baseUrl: serviceBase('speech'), credentials: 'include', fetch: fetchWithAuth });
export const contribution = createClient<Contribution>({ baseUrl: serviceBase('contribution'), credentials: 'include', fetch: fetchWithAuth });

export class ApiError extends Error {
  readonly code?: string;

  constructor(public readonly status: number, public readonly problem: unknown) {
    super(`HTTP ${status}`);
    if (typeof problem === 'object' && problem !== null && 'code' in problem && typeof problem.code === 'string') {
      this.code = problem.code;
    }
  }
}

type Result<T> = { data?: T; error?: unknown; response: Response };

export function requireOk({ error, response }: Result<unknown>): void {
  if (!response.ok) throw new ApiError(response.status, error);
}

export function requireData<T>(result: Result<T>): T {
  requireOk(result);
  if (result.data === undefined) throw new ApiError(result.response.status, 'Missing response data');
  return result.data;
}
