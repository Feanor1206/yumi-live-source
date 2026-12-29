// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openYumiChat } from '@/features/yumi/pet-events';
import { YumiPetLoader } from './yumi-pet-loader';

let pathname = '/';
vi.mock('@/i18n/navigation', () => ({ usePathname: () => pathname }));
vi.mock('next/dynamic', () => ({
  default: () => function Pet({ initialChatRequest }: { initialChatRequest?: { query?: string } }) {
    return <aside>{initialChatRequest?.query}</aside>;
  },
}));

describe('Yumi launcher on localized routes', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    pathname = '/';
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('keeps the landing notebook clear after idle and after returning from a lesson', () => {
    const { rerender } = render(<YumiPetLoader />);
    act(() => { vi.advanceTimersByTime(3000); });
    expect(screen.queryByRole('complementary')).toBeNull();

    pathname = '/learn';
    rerender(<YumiPetLoader />);
    act(() => { vi.advanceTimersByTime(3000); });
    expect(screen.getByRole('complementary')).toBeVisible();

    pathname = '/';
    rerender(<YumiPetLoader />);
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('cancels a queued idle callback at home and still opens chat immediately on the next route', () => {
    const cancelIdleCallback = vi.fn();
    vi.stubGlobal('requestIdleCallback', () => 42);
    vi.stubGlobal('cancelIdleCallback', cancelIdleCallback);
    pathname = '/assistant';
    const { rerender } = render(<YumiPetLoader />);
    act(() => { vi.advanceTimersByTime(3000); });
    pathname = '/';
    rerender(<YumiPetLoader />);
    expect(cancelIdleCallback).toHaveBeenCalledWith(42);
    act(() => { openYumiChat({ query: 'halo' }); });
    expect(screen.queryByRole('complementary')).toBeNull();

    pathname = '/dictionary';
    rerender(<YumiPetLoader />);
    expect(screen.queryByRole('complementary')).toBeNull();
    act(() => { openYumiChat({ query: 'wota' }); });
    expect(screen.getByRole('complementary')).toHaveTextContent('wota');
  });
});
