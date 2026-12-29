// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ComponentType } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import messages from '@/i18n/messages/en.json';
import type { AnswerResult, Exercise, ResponseValue } from '@/player/store';
import { ListenType } from './listen-type';
import { MatchPairs } from './match-pairs';
import { MultipleChoice } from './multiple-choice';
import { Speak } from './speak';
import { TranslateTyping } from './translate-typing';
import { WordBank } from './word-bank';
import type { ExerciseProps } from './types';

vi.mock('@/features/speech/use-recording', () => ({
  useRecording: (recorded: (key: string) => void) => ({
    status: 'idle', start: () => recorded('recordings/mock.wav'), stop: () => undefined,
  }),
}));

afterEach(cleanup);

function renderExercise(
  Component: ComponentType<ExerciseProps>,
  exercise: Partial<Exercise>,
  options?: { answer?: ResponseValue | null; disabled?: boolean; feedback?: AnswerResult | null },
) {
  const onAnswer = vi.fn();
  const exerciseBase: Exercise = {
    exercise_id: 'example', type: 'multiple_choice', skill: 'recognize', concept_ids: [], prompt_lang: 'bi', answer_lang: 'vi', requeued: false,
  };
  render(<NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
    <Component
      exercise={{ ...exerciseBase, ...exercise }}
      answer={options?.answer ?? null}
      disabled={options?.disabled ?? false}
      feedback={options?.feedback}
      onAnswer={onAnswer}
    />
  </NextIntlClientProvider>);
  return onAnswer;
}

it('submits the selected choice id', () => {
  const answer = renderExercise(MultipleChoice, { choices: [{ choice_id: 'one', text: 'xin chào' }, { choice_id: 'two', text: 'đứa trẻ' }] });
  fireEvent.click(screen.getByRole('button', { name: 'đứa trẻ' }));
  expect(answer).toHaveBeenCalledWith({ choice_id: 'two' });
});

it('marks wrong selected choice incorrect and highlights the correct option after grading', () => {
  renderExercise(
    MultipleChoice,
    { choices: [{ choice_id: 'one', text: 'xin chào' }, { choice_id: 'two', text: 'đứa trẻ' }] },
    {
      answer: { choice_id: 'two' },
      disabled: true,
      feedback: {
        exercise_id: 'example',
        verdict: 'incorrect',
        grade: 1,
        correct_answer: { choice_id: 'one', text: 'xin chào' },
        progress: { answered: 1, total: 2 },
      },
    },
  );

  const wrong = screen.getByRole('button', { name: 'đứa trẻ' });
  const right = screen.getByRole('button', { name: 'xin chào' });
  expect(wrong).toHaveAttribute('data-state', 'incorrect');
  expect(wrong.querySelector('svg')).toBeNull();
  expect(right).toHaveAttribute('data-state', 'correct');
  expect(right.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
});

it('resolves the correct choice by text fallback and marks correct selections', () => {
  renderExercise(
    MultipleChoice,
    { choices: [{ choice_id: 'one', text: 'xin chào' }, { choice_id: 'two', text: 'đứa trẻ' }] },
    {
      answer: { choice_id: 'one' },
      disabled: true,
      feedback: {
        exercise_id: 'example',
        verdict: 'correct',
        grade: 3,
        correct_answer: { text: 'xin chào' },
        progress: { answered: 1, total: 2 },
      },
    },
  );

  expect(screen.getByRole('button', { name: 'xin chào' })).toHaveAttribute('data-state', 'correct');
  expect(screen.getByRole('button', { name: 'đứa trẻ' })).not.toHaveAttribute('data-state');
});

it.each([TranslateTyping, ListenType])('submits typed text as the only answer field', (Component) => {
  const answer = renderExercise(Component, { prompt: { audio_url: '/media/content-audio/test.mp4' } });
  fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: 'xin chào' } });
  expect(answer).toHaveBeenCalledWith({ text: 'xin chào' });
});

it('submits all paired item identifiers in a pair array and keeps keyboard focus moving', () => {
  const answer = renderExercise(MatchPairs, {
    left_items: [{ item_id: 'l1', text: 'halo' }, { item_id: 'l2', text: 'tankyu' }],
    right_items: [{ item_id: 'r1', text: 'xin chào' }, { item_id: 'r2', text: 'cảm ơn' }],
  });
  const firstLeft = screen.getByRole('button', { name: 'halo' });
  const firstRight = screen.getByRole('button', { name: 'xin chào' });
  expect(firstRight.getAttribute('aria-disabled')).toBe('true');
  fireEvent.click(firstLeft);
  expect(firstRight.getAttribute('aria-disabled')).toBe('false');
  fireEvent.click(firstRight);
  expect(firstLeft.getAttribute('data-paired')).toBe('true');
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'tankyu' }));
  fireEvent.click(screen.getByRole('button', { name: 'tankyu' }));
  fireEvent.click(screen.getByRole('button', { name: 'cảm ơn' }));
  expect(answer).toHaveBeenCalledWith({ pairs: [{ left_id: 'l1', right_id: 'r1' }, { left_id: 'l2', right_id: 'r2' }] });
});

it('preserves the order of selected tile identifiers and hides used bank duplicates from AT', () => {
  const answer = renderExercise(WordBank, { tiles: [{ tile_id: 't1', text: 'tankyu' }, { tile_id: 't2', text: 'tumas' }] });
  fireEvent.click(screen.getByRole('button', { name: 'tumas' }));
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'tankyu' }));
  fireEvent.click(screen.getByRole('button', { name: 'tankyu' }));
  expect(answer).toHaveBeenLastCalledWith({ tile_ids: ['t2', 't1'] });
  expect(screen.getAllByRole('button', { name: 'tumas' })).toHaveLength(1);
});

it('submits the audio key returned from the upload', () => {
  const answer = renderExercise(Speak, { type: 'speak' });
  fireEvent.click(screen.getByRole('button', { name: 'Start recording' }));
  expect(answer).toHaveBeenCalledWith({ audio_key: 'recordings/mock.wav' });
});
