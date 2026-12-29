// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { ApiError } from '@/api/client';
import type { Lesson } from '@/features/learn/hooks';
import messages from '@/i18n/messages/en.json';
import { LoadError, Loading } from '@/components/status';
import { MatchPairs } from '@/player/exercises/match-pairs';
import { WordBank } from '@/player/exercises/word-bank';
import { DashboardSidebar } from './dashboard-sidebar';
import { IslandJourneyMap } from './island-journey-map';
import { LessonPretestPanel } from './lesson-pretest-panel';

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, prefetch: _prefetch, ...props }: { href: string; children: ReactNode; prefetch?: boolean; [key: string]: unknown }) => {
    void _prefetch;
    return <a href={href} {...props}>{children}</a>;
  },
}));

const sampleVocabulary: Lesson['vocabulary'] = [
  {
    concept_id: 'c-1',
    kind: 'word',
    level: 1,
    gloss_en: 'hello',
    expressions: [
      { expression_id: 'e-1', lang: 'bi', text: 'halo', is_primary: true, accepted_variants: [], audio: [] },
      { expression_id: 'e-2', lang: 'vi', text: 'xin chào', is_primary: true, accepted_variants: [], audio: [] },
    ],
  },
  {
    concept_id: 'c-2',
    kind: 'phrase',
    level: 1,
    gloss_en: 'good morning',
    expressions: [
      { expression_id: 'e-3', lang: 'bi', text: 'gud moning', is_primary: true, accepted_variants: [], audio: [] },
      { expression_id: 'e-4', lang: 'vi', text: 'chào buổi sáng', is_primary: true, accepted_variants: [], audio: [] },
    ],
  },
  {
    concept_id: 'c-3',
    kind: 'phrase',
    level: 1,
    gloss_en: 'thank you very much',
    expressions: [
      { expression_id: 'e-5', lang: 'bi', text: 'tankyu tumas', is_primary: true, accepted_variants: [], audio: [] },
      { expression_id: 'e-6', lang: 'vi', text: 'cảm ơn nhiều', is_primary: true, accepted_variants: [], audio: [] },
    ],
  },
];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('keeps number shortcuts working across questions and focuses the summary', () => {
  const onComplete = vi.fn();
  const { container } = render(
    <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
      <LessonPretestPanel
        vocabulary={sampleVocabulary}
        targetLang="bi"
        locale="en"
        startPending={false}
        onStartLesson={vi.fn()}
        onComplete={onComplete}
      />
    </NextIntlClientProvider>,
  );

  // Keep focus inside the quiz so number keys work throughout the round.
  const q1Heading = screen.getByRole('heading', { name: 'Guess before you learn' });
  expect(q1Heading).toHaveAttribute('tabindex', '-1');
  expect(document.activeElement).toBe(q1Heading);

  fireEvent.keyDown(document.activeElement!, { key: '1' });
  const next1 = screen.getByRole('button', { name: 'Next word' });
  expect(document.activeElement).toBe(next1);
  expect(container.querySelector<HTMLElement>('.progress-bar-fill')?.style.transform).toBe('scaleX(0.3333333333333333)');

  fireEvent.click(next1);
  expect(screen.getByText('Word 2 of 3')).toBeVisible();
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Guess before you learn' }));

  // Use the focused element without tabbing back into the quiz.
  fireEvent.keyDown(document.activeElement!, { key: '2' });
  const next2 = screen.getByRole('button', { name: 'Next word' });
  expect(document.activeElement).toBe(next2);

  fireEvent.click(next2);
  expect(screen.getByText('Word 3 of 3')).toBeVisible();
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Guess before you learn' }));

  fireEvent.keyDown(document.activeElement!, { key: '3' });
  const finish = screen.getByRole('button', { name: 'See warm-up result' });
  expect(document.activeElement).toBe(finish);

  fireEvent.click(finish);
  const summaryHeading = screen.getByRole('heading', { name: 'Warm-up ready' });
  expect(summaryHeading).toHaveAttribute('tabindex', '-1');
  expect(document.activeElement).toBe(summaryHeading);
  expect(onComplete).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole('button', { name: 'Guess again' }));
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Guess before you learn' }));
  fireEvent.keyDown(document.activeElement!, { key: '1' });
  expect(screen.getByRole('button', { name: 'Next word' })).toBeVisible();
});

it('shows course progress and pauses the streak animation off screen', () => {
  let observeCallback: IntersectionObserverCallback | undefined;
  const disconnect = vi.fn();
  class FakeIntersectionObserver {
    constructor(callback: IntersectionObserverCallback) {
      observeCallback = callback;
    }
    observe = vi.fn();
    disconnect = disconnect;
    unobserve = vi.fn();
  }
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);

  const units = [
    {
      id: 'unit-1',
      position: 1,
      title: { en: 'Greetings' },
      lessons: [
        { id: 'l-1', position: 1, title: { en: 'Hello' }, concept_count: 3, has_tip: false },
        { id: 'l-2', position: 2, title: { en: 'Thanks' }, concept_count: 3, has_tip: false },
      ],
    },
  ];
  const lessons = units[0].lessons.map((lesson, index) => ({
    lesson, unit: units[0], number: index + 1,
    state: index === 0 ? 'done' as const : 'available' as const,
  }));

  const { container, unmount } = render(
    <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
      <IslandJourneyMap lessons={lessons} percentComplete={50} locale="en" />
      <DashboardSidebar
        streakCount={4}
        streakExtendedToday
        todayIso="2026-12-05"
        historyItems={[{ day: '2026-12-05', xp: 20, goal_met: true }]}
        targetLang="bi"
        locale="en"
      />
    </NextIntlClientProvider>,
  );

  expect(container.querySelector<HTMLElement>('.yumi-progress-fill')?.style.transform).toBe('scaleX(0.5)');
  expect(container.querySelector('[data-lesson-stop="1"]')).toHaveAttribute('data-state', 'done');
  expect(container.querySelector('[data-lesson-stop="2"]')).toHaveAttribute('aria-current', 'step');
  expect(container.querySelector('[data-lesson-stop="2"]')).toHaveAttribute('href', '/lesson/l-2');
  expect(screen.getByRole('link', { name: 'Passport' })).toHaveClass('yumi-passport-link');
  expect(screen.getByRole('heading', { name: '4-day streak' })).toHaveClass('mono-value');

  const dayDots = screen.getAllByRole('img', { name: /(Studied|No study yet)/ });
  expect(dayDots).toHaveLength(7);
  expect(dayDots.some((dot) => dot.getAttribute('aria-current') === 'date')).toBe(true);

  const streakCard = container.querySelector('.yumi-streak-card');
  expect(streakCard).toHaveAttribute('data-in-view', 'true');
  act(() => {
    observeCallback?.([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver);
  });
  expect(streakCard).toHaveAttribute('data-in-view', 'false');

  unmount();
  expect(disconnect).toHaveBeenCalledTimes(1);
});

it('renders structural Loading skeletons with accessible status text and maps ApiError codes in LoadError', () => {
  const { container, rerender } = render(
    <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
      <Loading variant="dashboard" />
      <LoadError />
    </NextIntlClientProvider>,
  );

  expect(screen.getByRole('status')).toHaveTextContent('Loading…');
  expect(container.querySelector('.yumi-skeleton-dashboard')).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong. Try again.');

  rerender(
    <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
      <Loading variant="cards" />
      <LoadError error={new ApiError(429, { code: 'RATE_LIMITED' })} />
    </NextIntlClientProvider>,
  );

  expect(container.querySelector('.yumi-skeleton-cards')).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('Too many requests. Wait a moment and try again.');
});

it('exposes WordBank answer group role and MatchPairs screen-reader pair status', () => {
  const onAnswer = vi.fn();
  render(
    <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
      <WordBank
        exercise={{
          exercise_id: 'wb-1',
          type: 'word_bank',
          skill: 'produce',
          concept_ids: [],
          prompt_lang: 'vi',
          answer_lang: 'bi',
          requeued: false,
          tiles: [{ tile_id: 't1', text: 'halo' }],
        }}
        answer={null}
        disabled={false}
        onAnswer={onAnswer}
      />
      <MatchPairs
        exercise={{
          exercise_id: 'mp-1',
          type: 'match_pairs',
          skill: 'recognize',
          concept_ids: [],
          prompt_lang: 'bi',
          answer_lang: 'vi',
          requeued: false,
          left_items: [{ item_id: 'l1', text: 'halo' }],
          right_items: [{ item_id: 'r1', text: 'xin chào' }],
        }}
        answer={null}
        disabled={false}
        onAnswer={onAnswer}
      />
    </NextIntlClientProvider>,
  );

  expect(screen.getByRole('group', { name: 'Your answer' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'halo', pressed: false }));
  fireEvent.click(screen.getByRole('button', { name: 'xin chào' }));
  expect(screen.getByRole('button', { name: 'halo, Matched 1' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'xin chào, Matched 1' })).toBeVisible();
});
