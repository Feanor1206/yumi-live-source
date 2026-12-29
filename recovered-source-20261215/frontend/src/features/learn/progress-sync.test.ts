import { describe, expect, it } from 'vitest';
import { lessonProgressSyncKey, progressConfirmsLesson } from './progress-sync';

const time = '2026-12-13T00:00:00Z';
const pending = { sessionId: 's1', lessonId: 'lesson-2', completedAt: time, status: 'checking' } as const;
const row = { lesson_id: 'lesson-2', times_completed: 1, last_completed_at: time };

describe('Progress after a session', () => {
  it('does not unlock before the server confirms the right session time and lesson', () => {
    expect(progressConfirmsLesson(undefined, pending)).toBe(false);
    expect(progressConfirmsLesson([{ ...row, lesson_id: 'lesson-1' }], pending)).toBe(false);
    expect(progressConfirmsLesson([{ ...row, times_completed: 0 }], pending)).toBe(false);
    expect(progressConfirmsLesson([{ ...row, last_completed_at: '2026-12-12T23:59:58Z' }], pending)).toBe(false);
    expect(progressConfirmsLesson([{ ...row, last_completed_at: 'garbage' }], pending)).toBe(false);
    expect(progressConfirmsLesson([row], pending)).toBe(true);
  });
  it('keeps status isolated by course and learner', () => {
    expect(lessonProgressSyncKey('a', 'c1')).not.toEqual(lessonProgressSyncKey('b', 'c1'));
    expect(lessonProgressSyncKey('a', 'c1')).not.toEqual(lessonProgressSyncKey('a', 'c2'));
  });
});
