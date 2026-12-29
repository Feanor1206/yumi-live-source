// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import messages from '@/i18n/messages/en.json';
import { MultipleChoice } from '@/player/exercises/multiple-choice';
import type { ActiveSession, AnswerResult, ResponseValue } from '@/player/store';
import { LessonPlayer } from './lesson-player';

const submitMock = vi.hoisted(() => vi.fn());

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...props }: { href: string; children: ReactNode; [key: string]: unknown }) => (
    <a href={href} {...props}>{children}</a>
  ),
  useRouter: () => ({ replace: vi.fn() }),
}));

vi.mock('@/player/audio', () => ({
  prefetchAudio: (_exercises: unknown, progress: (loaded: number, total: number) => void) => {
    progress(0, 0);
    return Promise.resolve();
  },
}));

vi.mock('@/player/exercises/registry', () => ({
  exercises: {
    multiple_choice: MultipleChoice,
  },
  prefetchExerciseTypes: () => Promise.resolve([]),
}));

const sessionFixture: ActiveSession = {
  session_id: 'session-1',
  kind: 'lesson',
  course_id: 'course-1',
  lesson_id: 'lesson-1',
  status: 'active',
  created_at: '2026-12-04T00:00:00Z',
  expires_at: '2026-12-05T00:00:00Z',
  exercises: [
    {
      exercise_id: 'ex-1',
      type: 'multiple_choice',
      skill: 'recognize',
      concept_ids: ['c-1'],
      prompt_lang: 'bi',
      answer_lang: 'vi',
      requeued: false,
      prompt: { text: 'halo' },
      choices: [
        { choice_id: 'c-right', text: 'xin chào' },
        { choice_id: 'c-wrong', text: 'chào buổi sáng' },
      ],
    },
  ],
  results: [],
};

vi.mock('@/features/learn/session-hooks', () => ({
  useSession: () => ({ isError: false, refetch: vi.fn(), data: sessionFixture }),
  useSubmitAnswer: () => ({
    isPending: false,
    isError: false,
    reset: vi.fn(),
    mutate: (payload: { exercise_id: string; response: ResponseValue; response_ms: number; hints_used: number }, options?: { onSuccess?: (result: AnswerResult) => void }) => {
      submitMock(payload);
      options?.onSuccess?.({
        exercise_id: payload.exercise_id,
        verdict: 'incorrect',
        grade: 1,
        correct_answer: { choice_id: 'c-right', text: 'xin chào' },
        progress: { answered: 1, total: 1 },
      });
    },
  }),
  useFinishSession: () => ({ isPending: false, isError: false, mutate: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  submitMock.mockReset();
});

it('shows feedback and returns focus when the learner cancels leaving', () => {
  const { container } = render(
    <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
      <LessonPlayer sessionId="session-1" />
    </NextIntlClientProvider>,
  );

  const callout = container.querySelector('.player-prompt-callout');
  expect(callout).not.toBeNull();
  expect(callout?.querySelector('.player-prompt-lang')).toHaveTextContent('Bislama');
  const promptText = callout?.querySelector('.player-prompt-text');
  expect(promptText).toHaveTextContent('halo');
  expect(promptText).toHaveAttribute('lang', 'bi');

  const wrongButton = screen.getByRole('button', { name: 'chào buổi sáng' });
  const rightButton = screen.getByRole('button', { name: 'xin chào' });
  fireEvent.click(wrongButton);
  fireEvent.click(screen.getByRole('button', { name: 'Check answer' }));

  expect(wrongButton).toHaveAttribute('data-state', 'incorrect');
  expect(rightButton).toHaveAttribute('data-state', 'correct');
  expect(rightButton.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');

  const leaveButton = screen.getByRole('button', { name: 'Leave session' });
  fireEvent.click(leaveButton);
  expect(screen.getByRole('alertdialog')).toBeVisible();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Stay' }));

  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(document.activeElement).toBe(leaveButton);
});
