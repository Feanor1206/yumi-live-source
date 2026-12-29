import type { QueryClient } from '@tanstack/react-query';
import type { components as SessionApi } from '@/api/generated/session';
import type { operations } from '@/api/generated/progress';
import type { User } from '@/features/auth/hooks';
import type { CoursePath } from './hooks';
import { completedLessonIds, lessonStates } from './unlocks';

type Actor = Pick<User, 'id' | 'active_course_id'>;
type Completion = operations['getMyCompletions']['responses'][200]['content']['application/json']['items'][number];
type Rows = readonly Pick<Completion, 'lesson_id' | 'times_completed' | 'last_completed_at'>[];
type Session = Pick<SessionApi['schemas']['Session'], 'session_id' | 'lesson_id' | 'kind' | 'course_id' | 'status'>;
type Summary = Pick<SessionApi['schemas']['SessionSummary'], 'session_id' | 'lesson_id' | 'kind' | 'course_id' | 'completed_at'>;

type Before = {
  owner: string;
  course: string;
  session: string;
  lesson: string;
  index: number;
  next: string | null;
};
type Ticket = Before & { completedAt: number; expiresAt: number };
export type LessonMilestone = Pick<Before, 'lesson' | 'next'>;

// This hint controls the animation. Read progress from the server.
// Keep it in the current QueryClient until sign-out. A GET must leave it alone.
const key = ['lesson-milestone'] as const;

export function captureLessonStart(
  cache: QueryClient, user: Actor | null | undefined, session: Session | undefined,
): Before | null {
  cache.removeQueries({ queryKey: key, exact: true });
  if (!user?.id || !session?.lesson_id || session.kind !== 'lesson' || session.status !== 'active'
    || session.course_id !== user.active_course_id) return null;
  const path = cache.getQueryData<CoursePath>(['courses', session.course_id, 'path']);
  const rows = cache.getQueryData<Rows>(['progress', 'completions', session.course_id]);
  if (!path || path.course.id !== session.course_id || !rows) return null;
  const states = lessonStates(path.units, completedLessonIds(rows));
  if (states.get(session.lesson_id) !== 'available') return null;
  const ordered = [...states.keys()];
  const index = ordered.indexOf(session.lesson_id);
  const next = ordered[index + 1] ?? null;
  // Republishing can leave gaps. Don’t animate them as new lessons.
  if (next && states.get(next) !== 'locked') return null;
  return {
    owner: user.id, course: session.course_id, session: session.session_id,
    lesson: session.lesson_id, index, next,
  };
}

export function recordLessonFinish(cache: QueryClient, before: Before | null, summary: Summary) {
  if (!before || summary.kind !== 'lesson' || summary.session_id !== before.session
    || summary.lesson_id !== before.lesson || summary.course_id !== before.course) return;
  const completedAt = Date.parse(summary.completed_at);
  if (!Number.isFinite(completedAt)) return;
  cache.setQueryData<Ticket>(key, { ...before, completedAt, expiresAt: Date.now() + 90_000 });
}

export function takeLessonMilestone(
  cache: QueryClient, user: Actor, path: CoursePath, rows: Rows,
): LessonMilestone | null {
  const ticket = cache.getQueryData<Ticket>(key);
  if (!ticket) return null;
  const discard = () => cache.removeQueries({ queryKey: key, exact: true });
  if (ticket.owner !== user.id || ticket.course !== user.active_course_id
    || ticket.course !== path.course.id || Date.now() >= ticket.expiresAt) {
    discard();
    return null;
  }
  const row = rows.find((item) => item.lesson_id === ticket.lesson);
  if (!row || row.times_completed === 0) return null; // The progress service is still catching up.
  discard();
  if (row.times_completed !== 1 || Date.parse(row.last_completed_at) !== ticket.completedAt) return null;
  const states = lessonStates(path.units, completedLessonIds(rows));
  const ordered = [...states.keys()];
  if (ordered[ticket.index] !== ticket.lesson || states.get(ticket.lesson) !== 'done'
    || (ordered[ticket.index + 1] ?? null) !== ticket.next
    || (ticket.next && states.get(ticket.next) !== 'available')) return null;
  return { lesson: ticket.lesson, next: ticket.next };
}
