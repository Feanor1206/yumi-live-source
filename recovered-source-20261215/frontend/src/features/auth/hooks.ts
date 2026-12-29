'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getAccessToken, refreshAccessToken, setAccessToken, unauthenticatedEvent } from '@/api/auth';
import { ApiError, identity, publicIdentity, requireData, requireOk } from '@/api/client';
import type { components } from '@/api/generated/identity';

export { unauthenticatedEvent };

export type User = components['schemas']['User'];
type Register = components['schemas']['RegisterRequest'];
type Credentials = Pick<Register, 'email' | 'password'>;
export type LoginInput = { mode: 'login'; body: Credentials } | { mode: 'register'; body: Register };
export const currentUserKey = ['identity', 'me'] as const;

export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh';
}

export function useCurrentUser() {
  return useQuery({
    queryKey: currentUserKey,
    staleTime: 30_000,
    queryFn: async () => {
      if (!getAccessToken() && !await refreshAccessToken()) return null;
      try {
        return requireData(await identity.GET('/v1/me'));
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
  });
}

export function useAuthenticate() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async (input: LoginInput) => {
      const tokens = input.mode === 'register'
        ? requireData(await publicIdentity.POST('/v1/auth/register', { body: input.body }))
        : requireData(await publicIdentity.POST('/v1/auth/login', { body: input.body }));
      setAccessToken(tokens.access_token);
      return tokens.user;
    },
    onSuccess: (user) => {
      cache.clear();
      cache.setQueryData(currentUserKey, user);
    },
  });
}

export function useLogout() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async () => requireOk(await publicIdentity.POST('/v1/auth/logout')),
    onSuccess: () => {
      setAccessToken(null);
      cache.clear();
      cache.setQueryData(currentUserKey, null);
    },
  });
}

export function useUpdateProfile() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async (body: components['schemas']['UpdateProfileRequest']) => requireData(await identity.PATCH('/v1/me', { body })),
    onSuccess: (user) => cache.setQueryData(currentUserKey, user),
  });
}
