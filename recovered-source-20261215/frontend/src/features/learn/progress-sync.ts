import type { operations } from '@/api/generated/progress';

export type LessonProgressSync = {
  sessionId: string;
  lessonId: string;
  completedAt: string;
  status: 'checking' | 'delayed';
};

export const lessonProgressSyncKey = (owner: string, courseId: string) =>
  ['lesson-progress-sync', owner, courseId] as const;

export function progressConfirmsLesson(
  rows: readonly Pick<operations['getMyCompletions']['responses'][200]['content']['application/json']['items'][number], 'lesson_id' | 'times_completed' | 'last_completed_at'>[] | undefined,
  pending: LessonProgressSync,
): boolean {
  const expected = Date.parse(pending.completedAt);
  return !!rows?.some((item) =>
    item.lesson_id === pending.lessonId && Number.isSafeInteger(item.times_completed) && item.times_completed > 0
      && Date.parse(item.last_completed_at) >= expected,
  );
}
