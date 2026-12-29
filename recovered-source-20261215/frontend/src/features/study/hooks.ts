'use client';

import { queryOptions, useInfiniteQuery, useMutation, useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useMemo } from 'react';
import { browserFetch } from '@/api/auth';
import { content, identity, learner, progress, requireData, requireOk } from '@/api/client';
import type { components as Content } from '@/api/generated/content';

export type Concept = Content['schemas']['BundleConcept'];
export type DictionaryLanguage = '' | Content['schemas']['Course']['learner_lang'];

export function flattenWordPages<
  TItem extends { concept_id: string },
  TConcept extends { concept_id: string },
>(pages: readonly { items: readonly TItem[]; concepts: readonly TConcept[] }[] | undefined): {
  items: TItem[];
  conceptById: Map<string, TConcept>;
} {
  const items: TItem[] = [];
  const conceptById = new Map<string, TConcept>();
  if (!pages) return { items, conceptById };
  for (const page of pages) {
    items.push(...page.items);
    for (const concept of page.concepts) {
      conceptById.set(concept.concept_id, concept);
    }
  }
  return { items, conceptById };
}

export function useReviewStats(course: string | null) {
  const courseId = course ?? '';
  return useQuery({ queryKey: ['learner', course, 'stats'], enabled: !!course, refetchOnWindowFocus: true,
    queryFn: async () => requireData(await learner.GET('/v1/me/stats', { params: { query: { course_id: courseId } } })) });
}

function useWordPages(course: string | null, sort: 'weakest' | 'recent') {
  const courseId = course ?? '';
  return useInfiniteQuery({
    // These screens share cached words. Finishing a session invalidates the whole prefix.
    queryKey: ['learner', course, 'words', sort], enabled: !!course, staleTime: 10_000,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam, signal }) => requireData(await learner.GET('/v1/me/words', {
      params: { query: { course_id: courseId, sort, cursor: pageParam, limit: 20 } }, signal,
    })),
    getNextPageParam: (page) => page.next_cursor || undefined,
  });
}

// Forecasts use the scores alone, so skip the text and audio requests.
export function useWordStrengths(course: string | null) {
  const { data } = useWordPages(course, 'weakest');
  return useMemo(() => data?.pages.flatMap((page) => page.items) ?? [], [data]);
}

function conceptBatch(ids: string[]) {
  return queryOptions({
    queryKey: ['word-concepts', ids], enabled: ids.length > 0, staleTime: 60_000,
    queryFn: async ({ signal }) => requireData(await content.GET('/v1/concepts', {
      params: { query: { ids } }, querySerializer: { array: { style: 'form', explode: false } }, signal,
    })).items,
  });
}

function combineBatches(results: UseQueryResult<Concept[]>[]) {
  return {
    concepts: results.map((result) => result.data),
    retries: results.filter((result) => result.isError).map((result) => result.refetch),
  };
}

export function useMyWords(course: string | null, sort: 'weakest' | 'recent') {
  const words = useWordPages(course, sort);
  const raw = words.data;
  const queries = useMemo(() => raw?.pages.map((page) => conceptBatch(page.items.map((item) => item.concept_id))) ?? [], [raw]);
  const batches = useQueries({ queries, combine: combineBatches });
  const data = useMemo(() => {
    if (!raw) return undefined;
    const pages = [];
    // Keep earlier pages visible while the next set of definitions loads.
    for (const [index, page] of raw.pages.entries()) {
      const concepts = page.items.length ? batches.concepts[index] : [];
      if (!concepts) break;
      pages.push({ ...page, concepts });
    }
    return pages.length ? { pages, pageParams: raw.pageParams.slice(0, pages.length) } : undefined;
  }, [raw, batches.concepts]);
  const isError = words.isError || batches.retries.length > 0;
  return {
    data, isError, isPending: !isError && !data, hasNextPage: words.hasNextPage,
    isFetchingNextPage: words.isFetchingNextPage || Boolean(!isError && data && data.pages.length !== raw?.pages.length),
    fetchNextPage: words.fetchNextPage,
    refetch: () => batches.retries.length ? Promise.all(batches.retries.map((retry) => retry())) : words.refetch(),
  };
}

export function useDictionary(text: string, language: DictionaryLanguage, limit: 20 | 50 = 20) {
  return useQuery({ queryKey: ['dictionary', text, language, limit], enabled: !!text, staleTime: 60_000,
    queryFn: async ({ signal }) => requireData(await content.GET('/v1/dictionary', {
      params: { query: { q: text, lang: language || undefined, limit } }, fetch: browserFetch, credentials: 'omit', signal,
    })).items });
}

export function useWeeklyLeaderboard(week: string) {
  return useQuery({ queryKey: ['progress', 'leaderboard', week],
    queryFn: async () => requireData(await progress.GET('/v1/leaderboards/weekly', { params: { query: { week: week || undefined } } })) });
}

export function useXpHistory(days = 14) {
  return useQuery({ queryKey: ['progress', 'history', days],
    queryFn: async () => requireData(await progress.GET('/v1/me/history', { params: { query: { days } } })).items });
}

export function useChangePassword() {
  return useMutation({ mutationFn: async (body: { current_password: string; new_password: string }) => (
    requireOk(await identity.PUT('/v1/me/password', { body }))
  ) });
}
