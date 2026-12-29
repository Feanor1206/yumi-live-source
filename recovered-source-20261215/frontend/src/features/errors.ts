import { ApiError } from '@/api/client';

export const problemCodes = [
  'UNEXPECTED',
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'DEPENDENCY_UNAVAILABLE',
  'INTERNAL',
  'EMAIL_TAKEN',
  'INVALID_CREDENTIALS',
  'ACCOUNT_LOCKED',
  'INVALID_REFRESH_TOKEN',
  'REFRESH_TOKEN_REUSED',
  'WRONG_PASSWORD',
  'LESSON_NOT_PUBLISHABLE',
  'INVALID_TRANSITION',
  'IMPORT_INVALID',
  'NOTHING_TO_REVIEW',
  'CONTENT_UNAVAILABLE',
  'SESSION_EXPIRED',
  'SESSION_COMPLETED',
  'NOT_ENOUGH_ANSWERS',
  'TTS_UNAVAILABLE',
  'AUDIO_INVALID',
  'ASR_UNAVAILABLE',
  'CONSENT_VERSION_OUTDATED',
  'CONSENT_REQUIRED',
  'L1_REQUIRED',
  'WRONG_TARGET_LANG',
  'QUALITY_CHECK_FAILED',
  'DAILY_LIMIT',
  'OWN_CONTRIBUTION',
  'ALREADY_VOTED',
  'NOT_PENDING',
] as const;

export type ProblemErrorKey = (typeof problemCodes)[number];
export type ProblemIssue = { path?: string; field?: string; message?: string };

const knownErrorKey: Readonly<Record<string, ProblemErrorKey>> = Object.fromEntries(
  problemCodes.filter((code) => code !== 'UNEXPECTED').map((code) => [code, code]),
);

const statusFallback: Record<number, ProblemErrorKey> = {
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  410: 'SESSION_EXPIRED',
  422: 'VALIDATION_FAILED',
  429: 'RATE_LIMITED',
  500: 'INTERNAL',
  501: 'TTS_UNAVAILABLE',
  503: 'DEPENDENCY_UNAVAILABLE',
};

function toProblemIssue(entry: unknown): ProblemIssue | null {
  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return null;
  const issue: ProblemIssue = {};
  if ('path' in entry && typeof entry.path === 'string') issue.path = entry.path;
  if ('field' in entry && typeof entry.field === 'string') issue.field = entry.field;
  if ('message' in entry && typeof entry.message === 'string') issue.message = entry.message;
  return issue.path !== undefined || issue.field !== undefined || issue.message !== undefined ? issue : null;
}

export function problemCode(error: unknown): string | undefined {
  return error instanceof ApiError ? error.code : undefined;
}

export function problemStatus(error: unknown): number | undefined {
  return error instanceof ApiError ? error.status : undefined;
}

export function problemIssues(error: unknown): ProblemIssue[] | undefined {
  if (!(error instanceof ApiError)) return undefined;
  const { problem } = error;
  if (typeof problem !== 'object' || problem === null || !('errors' in problem) || !Array.isArray(problem.errors)) {
    return undefined;
  }
  const issues = problem.errors.flatMap((entry) => {
    const parsed = toProblemIssue(entry);
    return parsed ? [parsed] : [];
  });
  return issues.length ? issues : undefined;
}

export function errorKeyFor(error: unknown): ProblemErrorKey {
  if (!(error instanceof ApiError)) return 'UNEXPECTED';
  if (error.code && Object.hasOwn(knownErrorKey, error.code)) return knownErrorKey[error.code];
  return statusFallback[error.status] ?? 'UNEXPECTED';
}
