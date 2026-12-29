// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { recordDailyQuestProgress } from '@/features/learn/daily-quests';
import messages from '@/i18n/messages/en.json';
import { DailyQuestsCard } from './daily-quests-card';

const mocks = vi.hoisted(() => ({
  playChime: vi.fn(),
  emitYumiReaction: vi.fn(),
}));

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, prefetch: _prefetch, ...props }: { href: string; children: ReactNode; prefetch?: boolean; [key: string]: unknown }) => {
    void _prefetch;
    return <a href={href} {...props}>{children}</a>;
  },
}));

vi.mock('@/features/audio/tactile-chimes', () => ({
  playChime: mocks.playChime,
}));

vi.mock('@/features/yumi/pet-events', () => ({
  emitYumiReaction: mocks.emitYumiReaction,
}));

describe('DailyQuestsCard', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mocks.playChime.mockReset();
    mocks.emitYumiReaction.mockReset();
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it('renders 3 quests with GPU scaleX bars and celebrates once when hitting 3/3', () => {
    render(
      <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
        <DailyQuestsCard
          userId="learner-1"
          todayIso="2026-12-05"
          xpToday={20}
          dailyGoalXp={20}
        />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('heading', { name: 'Today’s quests' })).toBeVisible();
    expect(screen.getByText('1/3')).toBeVisible();
    expect(screen.getByText('20/20')).toBeVisible();
    expect(screen.getByText('0/1')).toBeVisible();
    expect(screen.getByText('0/3')).toBeVisible();
    expect(mocks.emitYumiReaction).not.toHaveBeenCalled();

    act(() => {
      recordDailyQuestProgress('recall', 'learner-1', { day: '2026-12-05' });
      recordDailyQuestProgress('speaking', 'learner-1', { day: '2026-12-05' });
    });

    expect(screen.getAllByText('3/3')).toHaveLength(2);
    expect(screen.getByRole('status')).toHaveTextContent('All 3 quests complete! Yumi is proud of you!');
    expect(mocks.emitYumiReaction).toHaveBeenCalledTimes(1);
    expect(mocks.emitYumiReaction).toHaveBeenCalledWith('celebrate');
    expect(mocks.playChime).toHaveBeenCalledTimes(1);
    expect(mocks.playChime).toHaveBeenCalledWith('questComplete');

    act(() => {
      recordDailyQuestProgress('audio', 'learner-1', { day: '2026-12-05' });
    });
    expect(mocks.emitYumiReaction).toHaveBeenCalledTimes(1);
    expect(mocks.playChime).toHaveBeenCalledTimes(1);
  });
});
