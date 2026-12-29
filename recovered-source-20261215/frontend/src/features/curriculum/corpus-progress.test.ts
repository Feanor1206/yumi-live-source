import { describe, expect, test } from 'vitest';
import { dueCorpusIds, gradeCorpusItem, parseCorpusProgress, trainingDay } from './corpus-progress';

const id = (index: number) => 'p-' + index.toString(16).padStart(24, '0');

describe('local corpus review', () => {
  test('expands recall intervals and resets when a card slips', () => {
    let state = {};
    state = gradeCorpusItem(state, id(1), 'remembered', 100);
    expect(state).toEqual({ [id(1)]: { step: 1, due: 101 } });
    expect(gradeCorpusItem(state, id(1), 'remembered', 100)).toBe(state);
    state = gradeCorpusItem(state, id(1), 'remembered', 101);
    expect(state).toEqual({ [id(1)]: { step: 2, due: 104 } });
    state = gradeCorpusItem(state, id(1), 'again', 104);
    expect(state).toEqual({ [id(1)]: { step: 0, due: 105 } });
    expect(gradeCorpusItem(state, 'invalidId', 'again', 104)).toBe(state);
  });
  test('prioritizes the longest-overdue items and limits each review to six', () => {
    const progress = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [
      id(i), { step: 1, due: 12 - i },
    ]));
    expect(dueCorpusIds(progress, 12).length).toBe(6);
    expect(dueCorpusIds(progress, 5)).toEqual([id(9), id(8), id(7)]);
    expect(dueCorpusIds(progress, 1)).toEqual([]);
  });
  test('discards malformed state and keeps only opaque review metadata', () => {
    expect(parseCorpusProgress(JSON.stringify({
      fake: { step: 0, due: 1 },
      [id(1)]: { step: 20, due: 2 },
      [id(2)]: { step: 1, due: 3, bi: 'not stored' },
    }))).toEqual({ [id(2)]: { step: 1, due: 3 } });
    expect(parseCorpusProgress('{')).toEqual({});
    expect(trainingDay(86_400_000)).toBe(1);
  });
});
