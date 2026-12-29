// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { useMyWords, useWordStrengths } from './hooks';

const api = vi.hoisted(() => ({ words: vi.fn(), definitions: vi.fn() }));
vi.mock('@/api/client', async (original) => ({
  ...await original<typeof import('@/api/client')>(),
  learner: { GET: api.words },
  content: { GET: api.definitions },
}));

const success = (data: unknown) => ({ data, response: { ok: true } });
const word = (concept_id: string) => ({ concept_id, last_review: '2026-12-04T00:00:00Z', skills: [] });
const concept = (concept_id: string) => ({ concept_id, expressions: [], kind: 'word', level: 1 });
function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { wrapper, client };
}

afterEach(() => { cleanup(); vi.resetAllMocks(); });

it('reuses forecast data and fetches definitions only for new pages', async () => {
  const { wrapper, client } = setup();
  api.words.mockResolvedValueOnce(success({ items: [word('a')], next_cursor: 'second' }))
    .mockResolvedValueOnce(success({ items: [word('b')], next_cursor: null }));
  api.definitions.mockResolvedValueOnce(success({ items: [concept('a')] }));

  const strengths = renderHook(() => useWordStrengths('course'), { wrapper });
  await waitFor(() => expect(strengths.result.current).toEqual([word('a')]));
  expect(api.words).toHaveBeenCalledTimes(1);
  expect(api.definitions).not.toHaveBeenCalled();

  const words = renderHook(() => useMyWords('course', 'weakest'), { wrapper });
  await waitFor(() => expect(words.result.current.data?.pages[0].concepts).toEqual([concept('a')]));
  expect(api.words).toHaveBeenCalledTimes(1);
  expect(api.definitions).toHaveBeenCalledTimes(1);
  let finishBatch!: (value: ReturnType<typeof success>) => void;
  api.definitions.mockReturnValueOnce(new Promise((resolve) => { finishBatch = resolve; }));
  await act(async () => { await words.result.current.fetchNextPage(); });
  await waitFor(() => expect(strengths.result.current).toEqual([word('a'), word('b')]));
  expect(words.result.current.data?.pages).toHaveLength(1);
  expect(words.result.current.isPending).toBe(false);
  expect(words.result.current.isFetchingNextPage).toBe(true);
  expect(api.definitions.mock.calls.map(([, options]) => options.params.query.ids)).toEqual([['a'], ['b']]);
  await act(async () => { finishBatch(success({ items: [concept('b')] })); });
  await waitFor(() => expect(words.result.current.data?.pages[1]?.concepts).toEqual([concept('b')]));
  expect(words.result.current.isFetchingNextPage).toBe(false);
  expect(words.result.current.hasNextPage).toBe(false);

  api.words.mockResolvedValueOnce(success({ items: [word('a')], next_cursor: 'second' }))
    .mockResolvedValueOnce(success({ items: [{ ...word('b'), last_review: '2026-12-05T00:00:00Z' }], next_cursor: null }));
  await act(async () => { await client.invalidateQueries({ queryKey: ['learner', 'course'] }); });
  await waitFor(() => expect(strengths.result.current[1].last_review).toBe('2026-12-05T00:00:00Z'));
  expect(api.words).toHaveBeenCalledTimes(4);
  expect(api.definitions).toHaveBeenCalledTimes(2);
});

it('retries failed definitions without downloading strengths again and never fetches an empty batch', async () => {
  const { wrapper } = setup();
  api.words.mockResolvedValueOnce(success({ items: [word('x')], next_cursor: null }))
    .mockResolvedValueOnce(success({ items: [], next_cursor: null }));
  api.definitions.mockRejectedValueOnce(new Error('content unavailable')).mockResolvedValueOnce(success({ items: [] }));
  const words = renderHook(({ course }) => useMyWords(course, 'weakest'), { wrapper, initialProps: { course: 'first' } });
  await waitFor(() => expect(words.result.current.isError).toBe(true));
  expect(words.result.current.isPending).toBe(false);
  await act(async () => { await words.result.current.refetch(); });
  await waitFor(() => expect(words.result.current.data?.pages[0]).toMatchObject({ items: [word('x')], concepts: [] }));
  expect(api.words).toHaveBeenCalledTimes(1);
  expect(api.definitions).toHaveBeenCalledTimes(2);
  words.rerender({ course: 'empty' });
  await waitFor(() => expect(words.result.current.data?.pages[0]).toMatchObject({ items: [], concepts: [] }));
  expect(api.definitions).toHaveBeenCalledTimes(2);
});
