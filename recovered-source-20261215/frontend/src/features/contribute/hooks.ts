'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { contribution, requireData, requireOk } from '@/api/client';
import type { components, operations } from '@/api/generated/contribution';
import { keeperGoal } from './weekly';

export type Contribution = components['schemas']['Contribution'];
export type TaskKind = components['schemas']['ContributionType'];
export type TaskLanguage = components['schemas']['Lang'];
export type ContributorProfile = components['schemas']['ContributorProfile'];
type Submit = operations['submitContribution']['requestBody']['content']['application/json'];

const consentKey = ['contribution', 'my-consent'] as const;

export function useConsent() {
  return useQuery({ queryKey: consentKey, queryFn: async () => requireData(await contribution.GET('/v1/me/consent')) });
}

export function useConsentDocument(enabled: boolean) {
  return useQuery({ queryKey: ['contribution', 'document'], enabled, staleTime: 60_000,
    queryFn: async () => requireData(await contribution.GET('/v1/consent/current')) });
}

export function useSaveConsent() {
  const cache = useQueryClient();
  return useMutation({ mutationFn: async ({ version, profile }: { version: string; profile: ContributorProfile }) => (
    requireData(await contribution.POST('/v1/me/consent', { body: { version, accept: true, profile } }))
  ), onSuccess: (state) => { cache.setQueryData(consentKey, state); } });
}

export function useWithdrawConsent() {
  const cache = useQueryClient();
  return useMutation({ mutationFn: async () => requireOk(await contribution.DELETE('/v1/me/consent')),
    onSuccess: async () => {
      cache.removeQueries({ queryKey: ['contribution', 'task'] });
      await Promise.all([
        cache.invalidateQueries({ queryKey: consentKey }),
        cache.invalidateQueries({ queryKey: ['contribution', 'history'] }),
      ]);
    } });
}

export function useContributorProfile() {
  const cache = useQueryClient();
  return useMutation({ mutationFn: async (body: ContributorProfile) => requireData(await contribution.PUT('/v1/me/contributor-profile', { body })),
    onSuccess: async () => { await cache.invalidateQueries({ queryKey: consentKey }); } });
}

export function useContributionStats(enabled: boolean) {
  return useQuery({ queryKey: ['contribution', 'stats'], enabled,
    queryFn: async () => requireData(await contribution.GET('/v1/stats')) });
}

export function useMyContributions(enabled: boolean, status?: 'accepted') {
  return useQuery({
    queryKey: ['contribution', 'history', status ?? 'recent'], enabled, refetchOnWindowFocus: true,
    queryFn: async ({ signal }) => requireData(await contribution.GET('/v1/me/contributions', {
      params: { query: { limit: status ? keeperGoal : 20, status } }, signal,
    })).items,
  });
}

export function useTask(type: TaskKind, revision: number, enabled: boolean, lang?: TaskLanguage) {
  return useQuery({ queryKey: ['contribution', 'task', type, lang, revision], enabled,
    staleTime: Infinity, gcTime: 0,
    queryFn: async ({ signal }) => {
      const result = await contribution.GET('/v1/tasks/next', { params: { query: { type, lang } }, signal });
      return result.response.status === 204 ? null : requireData(result);
    } });
}

export function useSubmitContribution() {
  const cache = useQueryClient();
  return useMutation({ mutationFn: async (body: Submit) => requireData(await contribution.POST('/v1/contributions', { body })),
    onSuccess: () => { void cache.invalidateQueries({ queryKey: ['contribution', 'history'] }); } });
}

export function useContributionVote() {
  const cache = useQueryClient();
  return useMutation({ mutationFn: async ({ id, vote }: { id: string; vote: 'up' | 'down' }) => (
    requireData(await contribution.POST('/v1/contributions/{contribution_id}/votes', { params: { path: { contribution_id: id } }, body: { vote } }))
  ), onSuccess: () => { void cache.invalidateQueries({ queryKey: ['contribution', 'stats'] }); } });
}
