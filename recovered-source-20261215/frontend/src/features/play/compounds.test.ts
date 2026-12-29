import { expect, it } from 'vitest';
import { compoundDeck } from './compound-deck';
import { advanceCompound, gradeCompound, startCompoundRound } from './compounds';

it('presents one meaning and distinct options in both languages for every sourced entry', () => {
  const round = startCompoundRound();
  expect(round.questions.map(({ entry }) => entry.source)).toEqual(['23-6', '23-25', '23-62', '23-100', '23-115', '23-123']);
  for (const { entry, options } of round.questions) {
    expect(entry.parts.map(({ word }) => word).join('')).toBe(entry.word.replaceAll(' ', ''));
    expect(options.filter(({ correct }) => correct)).toHaveLength(1);
    for (const locale of ['vi', 'en'] as const) {
      expect(new Set(options.map(({ text }) => text[locale])).size).toBe(4);
    }
  }
});

it('allows one checked guess per item and advances only after the guess', () => {
  const first = startCompoundRound();
  expect(advanceCompound(first)).toBe(first);
  expect(gradeCompound(first, -1)).toBe(first);
  const wrongIndex = first.questions[0].options.findIndex((option) => !option.correct);
  const correctIndex = first.questions[0].options.findIndex((option) => option.correct);
  const checked = gradeCompound(first, wrongIndex);
  expect(checked).toMatchObject({ index: 0, choice: wrongIndex, score: 0 });
  expect(gradeCompound(checked, correctIndex)).toBe(checked);
  expect(advanceCompound(checked)).toMatchObject({ index: 1, choice: null, score: 0 });
});

it('scores each correct choice once and reaches the end after the last explanation', () => {
  let round = startCompoundRound();
  for (const [index, question] of round.questions.entries()) {
    round = gradeCompound(round, question.options.findIndex(({ correct }) => correct));
    expect(round.score).toBe(index + 1);
    round = advanceCompound(round);
  }
  expect(round).toMatchObject({ index: compoundDeck.length, choice: null, score: compoundDeck.length });
  expect(advanceCompound(round)).toBe(round);
  expect(gradeCompound(round, 0)).toBe(round);
});
