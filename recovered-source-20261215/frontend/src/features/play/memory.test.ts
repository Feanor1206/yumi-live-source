import { expect, it } from 'vitest';
import { collectPairs, flipCard, hideMismatch, startRound } from './memory';

const pairs = [
  { id: 'hello', bi: 'Halo', vi: 'Xin chào' },
  { id: 'thanks', bi: 'Tankyu', vi: 'Cảm ơn' },
];

it('keeps one unambiguous pair per published bilingual expression', () => {
  const concepts = pairs.map(({ id, bi, vi }) => ({ id, expressions: [
    { lang: 'bi', is_primary: true, text: bi },
    { lang: 'vi', is_primary: true, text: vi },
  ] }));
  expect(collectPairs([...concepts,
    { id: 'duplicate', expressions: [{ lang: 'bi', is_primary: true, text: 'Halo' }, { lang: 'vi', is_primary: true, text: 'xin chào' }] },
    { id: 'untranslated', expressions: [{ lang: 'bi', is_primary: true, text: 'Halo' }] },
  ])).toEqual(pairs);
});

it('counts a turn when a pair is chosen and keeps correct cards face up', () => {
  const round = startRound(pairs, 2);
  const first = flipCard(round, 'hello:bi');
  expect(flipCard(first, 'hello:bi')).toBe(first);
  expect(first.moves).toBe(0);
  const matched = flipCard(first, 'hello:vi');
  expect(matched.matched).toEqual(['hello']);
  expect(matched.moves).toBe(1);
  expect(matched.open).toEqual([]);
  expect(flipCard(matched, 'hello:vi')).toBe(matched);
});

it('locks two mismatched cards and ignores a timer from an earlier round', () => {
  const round = flipCard(flipCard(startRound(pairs, 2), 'hello:bi'), 'thanks:vi');
  expect(round.open).toEqual(['hello:bi', 'thanks:vi']);
  expect(flipCard(round, 'thanks:bi')).toBe(round);
  const restarted = startRound(pairs, 2);
  expect(hideMismatch(restarted, round.open)).toBe(restarted);
  const closed = hideMismatch(round, round.open);
  expect(closed.open).toEqual([]);
  expect(closed.moves).toBe(1);
});
