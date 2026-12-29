'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useCurrentUser } from '@/features/auth/hooks';
import { useCourses, useProgressSummary } from '@/features/learn/hooks';
import { mistakesKey, readMistakes } from '@/features/mistakes/storage';
import { flattenWordPages, useMyWords, useReviewStats, type Concept } from '@/features/study/hooks';
import type { WordStrength } from '@/features/study/mastery';
import { buildCoachPlan, type CoachPlan } from './coach';

export type CourseDirection = {
  learnerLang: 'vi' | 'bi';
  targetLang: 'vi' | 'bi';
};

export type UseYumiCoachResult = {
  plan: CoachPlan;
  isLoading: boolean;
  isSignedIn: boolean;
  userId: string | null;
  courseId: string | null;
  direction: CourseDirection;
  weakestWords: WordStrength[];
  concepts: Concept[];
};

export function useYumiCoach(): UseYumiCoachResult {
  const [openedAt] = useState(Date.now);
  const userQuery = useCurrentUser();
  const user = userQuery.data ?? null;
  const isSignedIn = Boolean(user);
  const courseId = user?.active_course_id ?? null;

  const coursesQuery = useCourses();
  const statsQuery = useReviewStats(courseId);
  const wordsQuery = useMyWords(courseId, 'weakest');
  const summaryQuery = useProgressSummary(isSignedIn);
  const mistakesQuery = useQuery({
    queryKey: mistakesKey(user?.id ?? '', courseId ?? ''),
    enabled: Boolean(user?.id && courseId),
    queryFn: () => readMistakes(user?.id ?? '', courseId ?? ''),
    retry: false,
  });

  const activeCourse = useMemo(
    () => (coursesQuery.data ?? []).find((course) => course.id === courseId) ?? null,
    [coursesQuery.data, courseId],
  );

  const direction: CourseDirection = useMemo(() => ({
    learnerLang: activeCourse?.learner_lang ?? 'vi',
    targetLang: activeCourse?.target_lang ?? 'bi',
  }), [activeCourse]);

  const { weakestWords, concepts } = useMemo(() => {
    const flattened = flattenWordPages(wordsQuery.data?.pages);
    return {
      weakestWords: flattened.items,
      concepts: [...flattened.conceptById.values()],
    };
  }, [wordsQuery.data]);

  const plan = useMemo(() => buildCoachPlan({
    signedIn: isSignedIn,
    stats: statsQuery.data ?? null,
    weakestWords,
    concepts,
    mistakes: mistakesQuery.data ?? [],
    summary: summaryQuery.data ?? null,
    now: openedAt,
  }), [isSignedIn, statsQuery.data, weakestWords, concepts, mistakesQuery.data, summaryQuery.data, openedAt]);

  const isLoading = userQuery.isPending
    || (isSignedIn && Boolean(courseId) && (statsQuery.isPending || wordsQuery.isPending || summaryQuery.isPending));

  return {
    plan,
    isLoading,
    isSignedIn,
    userId: user?.id ?? null,
    courseId,
    direction,
    weakestWords,
    concepts,
  };
}
