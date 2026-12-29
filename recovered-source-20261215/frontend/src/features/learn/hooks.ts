'use client';

import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { content, progress, requireData, sessions } from '@/api/client';
import type { components as Content } from '@/api/generated/content';
import type { components as Session } from '@/api/generated/session';
import { deviceTimeZone } from '@/features/auth/hooks';
import { readExerciseSettings } from '@/player/settings';
export { buildWeekDays, dailyGoalOptions } from './schedule';

export type Course = Content['schemas']['Course'];
export type CoursePath = Content['schemas']['CoursePath'];
export type Lesson = Content['schemas']['LessonDetail'];
export type StartSession = Session['schemas']['StartSessionRequest'];

export function localized(value: Content['schemas']['LocalizedText'] | undefined, locale: string): string {
  return (locale === 'en' ? value?.en ?? value?.vi : value?.vi ?? value?.en) ?? '';
}

export function useCourses() {
  return useQuery({
    queryKey: ['courses'], staleTime: 60_000,
    queryFn: async () => requireData(await content.GET('/v1/courses')).items,
  });
}

export function courseCompletions(courseId: string) {
  return queryOptions({
    queryKey: ['progress', 'completions', courseId],
    queryFn: async ({ signal }) => requireData(await progress.GET('/v1/me/courses/{course_id}/completions', {
      params: { path: { course_id: courseId } }, signal,
    })).items,
  });
}

export function useLearningPath(courseId: string | null, refreshCompletionsUntil = 0) {
  const id = courseId ?? '';
  const path = useQuery({
    queryKey: ['courses', id, 'path'], enabled: !!courseId, staleTime: 60_000,
    queryFn: async () => requireData(await content.GET('/v1/courses/{course_id}/path', { params: { path: { course_id: id } } })),
  });
  const completions = useQuery({
    ...courseCompletions(id),
    enabled: !!courseId,
    refetchInterval: () => Date.now() < refreshCompletionsUntil ? 1_000 : false,
  });
  return { path, completions };
}

export function useLesson(lessonId: string) {
  return useQuery({
    queryKey: ['lessons', lessonId], staleTime: 60_000,
    queryFn: async () => requireData(await content.GET('/v1/lessons/{lesson_id}', { params: { path: { lesson_id: lessonId } } })),
  });
}

export function useStartSession() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async (body: Omit<StartSession, 'client_tz'>) => requireData(await sessions.POST('/v1/sessions', {
      body: { ...readExerciseSettings(), client_tz: deviceTimeZone(), ...body },
    })),
    onSuccess: (session) => cache.setQueryData(['session', session.session_id], session),
  });
}

export function useProgressSummary(enabled = true) {
  return useQuery({
    queryKey: ['progress', 'summary'], enabled,
    queryFn: async () => requireData(await progress.GET('/v1/me/summary')),
  });
}
