import { describe, expect, it } from 'vitest';
import { ApiError } from '@/api/client';
import en from '@/i18n/messages/en.json';
import vi from '@/i18n/messages/vi.json';
import { errorKeyFor, problemCode, problemCodes, problemIssues, problemStatus } from './errors';

describe('problem code error mapping', () => {
  it('defines bilingual messages for every supported problem code', () => {
    expect(Object.keys(vi.errors).sort()).toEqual([...problemCodes].sort());
    expect(Object.keys(en.errors).sort()).toEqual([...problemCodes].sort());
  });

  it('uses the problem code before falling back to HTTP status', () => {
    expect(errorKeyFor(new ApiError(409, { code: 'EMAIL_TAKEN' }))).toBe('EMAIL_TAKEN');
    expect(errorKeyFor(new ApiError(429, { code: 'ACCOUNT_LOCKED' }))).toBe('ACCOUNT_LOCKED');
    expect(errorKeyFor(new ApiError(422, { code: 'QUALITY_CHECK_FAILED' }))).toBe('QUALITY_CHECK_FAILED');
    expect(errorKeyFor(new ApiError(410, { code: 'UNKNOWN_CUSTOM_CODE' }))).toBe('SESSION_EXPIRED');
    expect(errorKeyFor(new ApiError(500, { code: 'toString' }))).toBe('INTERNAL');
    expect(errorKeyFor(new ApiError(503, null))).toBe('DEPENDENCY_UNAVAILABLE');
    expect(errorKeyFor(new ApiError(418, null))).toBe('UNEXPECTED');
    expect(errorKeyFor(new Error('network'))).toBe('UNEXPECTED');
  });

  it('extracts status, code, and structured field issues only from ApiError', () => {
    const error = new ApiError(409, {
      code: 'LESSON_NOT_PUBLISHABLE',
      errors: [{ field: 'items', message: 'At least three lesson items are required' }],
    });
    expect(problemCode(error)).toBe('LESSON_NOT_PUBLISHABLE');
    expect(problemStatus(error)).toBe(409);
    expect(problemIssues(error)).toEqual([{ field: 'items', message: 'At least three lesson items are required' }]);
    expect(problemCode(new Error('plain'))).toBeUndefined();
    expect(problemStatus(new Error('plain'))).toBeUndefined();
    expect(problemIssues(new ApiError(422, { code: 'VALIDATION_FAILED' }))).toBeUndefined();
    expect(problemIssues(new ApiError(422, {
      code: 'IMPORT_INVALID',
      errors: [null, 'bad', ['nested'], { field: 123 }, { path: '/concepts/0', message: 'Invalid item' }],
    }))).toEqual([{ path: '/concepts/0', message: 'Invalid item' }]);
    expect(problemIssues(new ApiError(422, { code: 'VALIDATION_FAILED', errors: [null, 42] }))).toBeUndefined();
  });
});
