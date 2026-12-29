'use client';

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { requireData, sessions } from '@/api/client';
import type { components } from '@/api/generated/session';
import { currentUserKey, type User } from '@/features/auth/hooks';
import { createMistake, type Mistake } from '@/features/mistakes/mistakes';
import { mistakesKey, saveMistakes } from '@/features/mistakes/storage';
import { courseCompletions } from './hooks';
import { captureLessonStart, recordLessonFinish } from './lesson-milestone';
import { lessonProgressSyncKey, progressConfirmsLesson, type LessonProgressSync } from './progress-sync';

type Session = components['schemas']['Session'];
type Exercise = Session['exercises'][number];
type Answer = components['schemas']['SubmitAnswerRequest'];
type Summary = components['schemas']['SessionSummary'];

const sessionKey = (id: string) => ['session', id] as const;
const resultKey = (id: string) => ['session', id, 'summary'] as const;
const routeParams = (id: string) => ({ path: { session_id: id } });

export function indexSessionExercises(session: Pick<Session, 'exercises' | 'results'>): Map<string, Exercise> {
  const indexed = new Map<string, Exercise>();
  for (const item of session.exercises) indexed.set(item.exercise_id, item);
  for (const item of session.results) {
    if (item.requeued_exercise && !indexed.has(item.requeued_exercise.exercise_id)) {
      indexed.set(item.requeued_exercise.exercise_id, item.requeued_exercise);
    }
  }
  return indexed;
}

function recordMistakes(cache: QueryClient, userId: string | undefined, courseId: string, entries: Mistake[]) {
  if (!userId || !entries.length || cache.getQueryData<User>(currentUserKey)?.id !== userId) return;
  // CONTRACT-PENDING: CR-014 restores older corrections and syncs across devices.
  void saveMistakes(userId, courseId, entries)
    .then(() => cache.invalidateQueries({ queryKey: mistakesKey(userId, courseId) }))
    .catch(() => { /* A local notebook failure must not interrupt a graded session. */ });
}

export function useSession(id: string) {
  const cache = useQueryClient();
  return useQuery({ queryKey: sessionKey(id), staleTime: 5_000,
    queryFn: async ({ signal }) => {
      const userId = cache.getQueryData<User>(currentUserKey)?.id;
      const session = requireData(await sessions.GET('/v1/sessions/{session_id}', { params: routeParams(id), signal }));
      const knownExercises = indexSessionExercises(session);
      const createdAt = Date.parse(session.created_at);
      const recordedAt = Number.isFinite(createdAt) ? createdAt : Date.now();
      const entries = session.results.flatMap((result) => {
        const exercise = knownExercises.get(result.exercise_id);
        const entry = exercise && createMistake(id, exercise, result, recordedAt);
        return entry ? [entry] : [];
      });
      recordMistakes(cache, userId, session.course_id, entries);
      return session;
    } });
}

export function useSubmitAnswer(id: string) {
  const cache = useQueryClient();
  return useMutation({
    onMutate: () => cache.getQueryData<User>(currentUserKey)?.id,
    mutationFn: async (body: Answer) => requireData(await sessions.POST('/v1/sessions/{session_id}/answers', { params: routeParams(id), body })),
    onSuccess: (result, { response }, userId) => {
      if (!userId || cache.getQueryData<User>(currentUserKey)?.id !== userId) return;
      const session = cache.getQueryData<Session>(sessionKey(id));
      if (!session || session.results.some((item) => item.exercise_id === result.exercise_id)) return;
      const exercise = indexSessionExercises(session).get(result.exercise_id);
      const entry = exercise && createMistake(id, exercise, result, Date.now(), response);
      if (entry) recordMistakes(cache, userId, session.course_id, [entry]);

      const retry = result.requeued_exercise;
      cache.setQueryData<Session>(sessionKey(id), { ...session, results: [...session.results, result],
        exercises: retry && !session.exercises.some((item) => item.exercise_id === retry.exercise_id) ? [...session.exercises, retry] : session.exercises });
    },
  });
}

async function refreshProgress(cache: QueryClient, summary: Summary, owner: string) {
  const scope = lessonProgressSyncKey(owner, summary.course_id);
  const pending: LessonProgressSync | null = summary.kind === 'lesson' && summary.lesson_id
    ? { sessionId: summary.session_id, lessonId: summary.lesson_id, completedAt: summary.completed_at, status: 'checking' }
    : null;
  const currentOwner = () => cache.getQueryData<User>(currentUserKey)?.id === owner;
  const current = cache.getQueryData<LessonProgressSync>(scope);
  if (pending && (!current || Date.parse(current.completedAt) <= Date.parse(pending.completedAt))) {
    cache.setQueryData(scope, pending);
  }
  const ownsMarker = () => currentOwner() && pending !== null
    && cache.getQueryData<LessonProgressSync>(scope)?.sessionId === pending.sessionId;
  const markDelayed = () => {
    if (pending && ownsMarker()) cache.setQueryData(scope, { ...pending, status: 'delayed' });
  };
  // Keep retry available even if the request outlasts polling.
  const deadline = pending ? setTimeout(markDelayed, 5_000) : undefined;

  try {
    let confirmed = false;
    // Session finishes before Progress consumes its event. Only server data may unlock a new lesson.
    for (let attempt = 0; attempt < 5; attempt++) {
      if (attempt || !pending) await new Promise((resolve) => setTimeout(resolve, 1_000));
      if (!currentOwner()) return;
      if (!pending) break;
      const items = await cache.fetchQuery(courseCompletions(summary.course_id)).catch(() => undefined);
      if (progressConfirmsLesson(items, pending)) { confirmed = true; break; }
    }
    if (!currentOwner()) return;
    if (ownsMarker()) {
      if (confirmed) cache.setQueryData(scope, null);
      else markDelayed();
    }
    await Promise.all([
      cache.invalidateQueries({
        queryKey: ['progress'],
        predicate: ({ queryKey }) => !confirmed || queryKey[1] !== 'completions' || queryKey[2] !== summary.course_id,
      }),
      cache.invalidateQueries({ queryKey: ['learner', summary.course_id] }),
    ]);
  } finally {
    if (deadline !== undefined) clearTimeout(deadline);
  }
}

async function complete(id: string, cache: QueryClient) {
  const owner = cache.getQueryData<User>(currentUserKey)?.id;
  const summary = requireData(await sessions.POST('/v1/sessions/{session_id}/complete', { params: routeParams(id) }));
  if (owner && cache.getQueryData<User>(currentUserKey)?.id === owner) void refreshProgress(cache, summary, owner);
  return summary;
}

export function useFinishSession(id: string) {
  const cache = useQueryClient();
  return useMutation({
    onMutate: () => {
      const user = cache.getQueryData<User>(currentUserKey);
      const before = captureLessonStart(cache, user, cache.getQueryData<Session>(sessionKey(id)));
      return { owner: user?.id, before };
    },
    mutationFn: () => complete(id, cache),
    onSuccess: (summary, _, context) => {
      const user = cache.getQueryData<User>(currentUserKey);
      if (!context?.owner || user?.id !== context.owner) return;
      if (user.active_course_id === summary.course_id && id === summary.session_id) {
        recordLessonFinish(cache, context.before, summary);
      }
      cache.setQueryData(resultKey(id), summary);
      cache.setQueryData<Session>(sessionKey(id), (session) => session && ({ ...session, status: 'completed' }));
    },
  });
}

export function useSessionSummary(id: string) {
  const cache = useQueryClient();
  return useQuery({ queryKey: resultKey(id), queryFn: () => complete(id, cache), staleTime: Infinity });
}
