'use client';

import { useQuery } from '@tanstack/react-query';
import { mistakesKey, readMistakes } from './storage';

export function useMistakes(userId: string, courseId: string) {
  return useQuery({
    queryKey: mistakesKey(userId, courseId),
    queryFn: () => readMistakes(userId, courseId),
    retry: false,
  });
}
