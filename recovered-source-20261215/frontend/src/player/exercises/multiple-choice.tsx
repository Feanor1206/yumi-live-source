'use client';

import { CheckIcon } from '@/components/ui/icons';
import type { ExerciseProps } from './types';

export function MultipleChoice({ exercise, answer, disabled, feedback, onAnswer }: ExerciseProps) {
  const correctId = feedback
    ? feedback.correct_answer?.choice_id
      ?? (feedback.correct_answer?.text
        ? exercise.choices?.find((choice) => choice.text === feedback.correct_answer?.text)?.choice_id
        : feedback.verdict === 'correct' ? answer?.choice_id : undefined)
    : undefined;

  return <div className="stack">{exercise.choices?.map((item, index) => {
    const selected = answer?.choice_id === item.choice_id;
    const isCorrect = !!feedback && (item.choice_id === correctId || (selected && feedback.verdict === 'correct'));
    const isIncorrect = !!feedback && selected && !isCorrect && feedback.verdict !== 'correct';
    const state = isCorrect ? 'correct' : isIncorrect ? 'incorrect' : undefined;

    return <button className="choice" type="button" key={item.choice_id}
      data-state={state}
      aria-pressed={selected} aria-keyshortcuts={String(index + 1)} disabled={disabled} onClick={() => onAnswer({ choice_id: item.choice_id })}>
      <span className="choice-key" aria-hidden="true">{index + 1}</span>
      <span className="choice-label" lang={exercise.answer_lang}>{item.text}</span>
      {isCorrect && <CheckIcon className="choice-state-icon" aria-hidden="true" />}
    </button>;
  })}</div>;
}
