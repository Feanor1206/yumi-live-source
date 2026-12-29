'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { contribution, identity, requireData } from '@/api/client';
import type { operations } from '@/api/generated/contribution';
import type { User } from '@/features/auth/hooks';

export type Role = User['roles'][number];
type ExportBody = operations['createExport']['requestBody']['content']['application/json'];
type PromptBody = operations['importPrompts']['requestBody']['content']['application/json'];

export function useUsers(query: string, cursor?: string) {
  return useQuery({ queryKey: ['admin', 'users', query, cursor], queryFn: async () => requireData(await identity.GET('/v1/admin/users', {
    params: { query: { q: query || undefined, cursor } },
  })) });
}

export function useSetRoles() {
  const cache = useQueryClient();
  return useMutation({ mutationFn: async ({ id, roles }: { id: string; roles: Role[] }) => requireData(await identity.PUT('/v1/admin/users/{user_id}/roles', {
    params: { path: { user_id: id } }, body: { roles },
  })), onSuccess: () => { void cache.invalidateQueries({ queryKey: ['admin', 'users'] }); } });
}

export function useReviewQueue(cursor?: string) {
  return useQuery({ queryKey: ['admin', 'review', cursor], queryFn: async () => requireData(await contribution.GET('/v1/review/queue', { params: { query: { cursor } } })) });
}

export function useDecideContribution() {
  const cache = useQueryClient();
  return useMutation({ mutationFn: async ({ id, decision, corrected, note }: { id: string; decision: 'accept' | 'reject'; corrected?: string; note?: string }) => requireData(
    await contribution.POST('/v1/review/{contribution_id}/decision', {
      params: { path: { contribution_id: id } }, body: { decision, corrected_text: corrected, note },
    }),
  ), onSuccess: () => {
    void cache.invalidateQueries({ queryKey: ['admin', 'review'] });
    void cache.invalidateQueries({ queryKey: ['contribution', 'stats'] });
  } });
}

export function usePromptImport() {
  return useMutation({ mutationFn: async (body: PromptBody) => requireData(await contribution.POST('/v1/admin/prompts/import', { body })) });
}

export function useCreateExport() {
  const cache = useQueryClient();
  return useMutation({ mutationFn: async (body: ExportBody) => requireData(await contribution.POST('/v1/admin/exports', { body })),
    onSuccess: (job) => { cache.setQueryData(['admin', 'exports', job.id], job); } });
}

export function useExport(jobId: string | undefined) {
  const id = jobId ?? '';
  return useQuery({
    queryKey: ['admin', 'exports', id],
    enabled: !!jobId,
    queryFn: async () => requireData(await contribution.GET('/v1/admin/exports/{export_id}', { params: { path: { export_id: id } } })),
    refetchInterval: ({ state }) => (state.data && ['queued', 'running'].includes(state.data.status) ? 1_500 : false),
  });
}
