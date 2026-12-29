import { expect, it } from 'vitest';
import { buildLearningPlan, type LearningEntry } from './corpus-learning-plan';

const row = (id: string, topic = 'A', kind: LearningEntry['kind'] = 'sentence', bi = 'X' + id, vi = 'Y' + id): LearningEntry =>
  ({ id, topic, kind, bi, vi });

it('paces every ID exactly once and is independent of source order or UI locale', () => {
  const data = Array.from({ length: 31 }, (_, i) => row(String(i), i < 18 ? 'A' : 'B'));
  const a = buildLearningPlan(data);
  const b = buildLearningPlan([...data].reverse());
  expect(a.stats).toMatchObject({ total: 31, topics: 2, batches: 6 });
  expect(a.topics).toEqual(b.topics);
  const seen: string[] = [];
  const batchIds = new Set<string>();
  for (const [topicIndex, topic] of a.topics.entries()) {
    const sizes = [];
    for (let index = 0; index < topic.batches; index += 1) {
      const batch = a.session(topicIndex, index)!;
      expect(batch).toEqual(b.batch({ topic: topic.topic, index }));
      expect(batch.totalBatches).toBe(topic.batches);
      expect(batch.fresh.every((x) => x.topic === topic.topic)).toBe(true);
      sizes.push(batch.fresh.length);
      batchIds.add(batch.id);
      seen.push(...batch.fresh.map((x) => x.id));
    }
    expect(Math.max(...sizes)).toBeLessThanOrEqual(6);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
  }
  expect(batchIds.size).toBe(6);
  expect(seen.sort()).toEqual(data.map((x) => x.id).sort());
});

it('prefers short prompts and common tokens within a length tie, then stable IDs', () => {
  const plan = buildLearningPlan([
    row('a', 'X', 'sentence', 'Z8', 'Q8'),
    row('b', 'X', 'sentence', 'Z3', 'Q3'),
    row('c', 'X', 'sentence', 'Z3 Z4', 'Q3 Q4'),
    row('d', 'Y', 'sentence', 'Z7 Z6 Z5', 'Q1 Q2 Q9'),
  ]);
  expect(plan.topics[0].topic).toBe('X');
  expect(plan.session(0, 0)?.fresh.map((e) => e.id)).toEqual(['b', 'a', 'c']);
});

it('preserves distinct labels and links only a unique, bounded literal match on both sides', () => {
  const plan = buildLearningPlan([
    row('w', 'A', 'word', 'X', 'Yá'),
    row('ok', 'a', 'sentence', 'T x!', 'T Ya\u0301!'),
    row('accent', 'a', 'sentence', 'T X', 'T Ya'),
    row('part', 'a', 'sentence', 'T XY', 'T Yá'),
    row('digit', 'a', 'sentence', 'T X2', 'T Yá'),
    row('hyphen', 'a', 'sentence', 'T X-Y', 'T Yá'),
    row('quote', 'a', 'sentence', 'T X’s', 'T Yá'),
    row('dup', 'a', 'sentence', 'X X', 'T Yá'),
    row('other', 'B', 'sentence', 'T X', 'T Yá'),
  ]);
  expect(plan.stats).toMatchObject({ linkedSentences: 1, linkedWords: 1, topics: 3 });
  const unit = plan.batch({ topic: 'A', index: 0 })!;
  expect(unit.links).toEqual([{ wordId: 'w', sentenceId: 'ok' }]);
  expect(unit.context.map((c) => c.id)).toEqual(['ok']);
  expect(unit.fresh.map((c) => c.id)).toEqual(['w']);
  expect(plan.batch({ topic: 'B', index: 0 })?.links).toEqual([]);
});

it('limits context to two extra items and never counts it as extra fresh coverage', () => {
  const terms = Array.from({ length: 6 }, (_, i) => row('t' + i, 'A', 'word', 'X' + i, 'Y' + i));
  const examples = terms.map(({ bi, vi }, i) => row('s' + i, 'a', 'sentence', 'T ' + bi, 'R ' + vi));
  const plan = buildLearningPlan([...terms, ...examples]);
  const batch = plan.batch({ topic: 'A', index: 0 })!;
  expect(batch.context.length).toBe(2);
  expect(batch.links).toHaveLength(2);
  expect(batch.fresh).toHaveLength(6);
  expect(plan.stats.total).toBe(12);
});

it('does not schedule reviews: selects at most six caller-provided, distinct earlier IDs', () => {
  const data = Array.from({ length: 18 }, (_, i) => row(String(i)));
  const plan = buildLearningPlan([...data, row('outside', 'else')]);
  const prior = plan.batch({ topic: 'A', index: 0 })!.fresh.map((e) => e.id);
  const later = plan.batch({ topic: 'A', index: 2 })!.fresh;
  const dueIds = ['outside', 'unknown', later[0].id, prior[1], prior[1], ...prior, ...data.map((e) => e.id)];
  const result = plan.batch({ topic: 'A', index: 2, dueIds })!;
  expect(result.review.map((e) => e.id)).toEqual([prior[1], prior[0], ...prior.slice(2)]);
  expect(result.fresh).toEqual(later);
  expect(plan.batch({ topic: 'A', index: 0, dueIds })?.review).toEqual([]);
});

it('fails closed for invalid source rows, labels or non-integer cursors and never wraps', () => {
  const plan = buildLearningPlan([row('x')]);
  for (const n of [-1, 1, 0.5, Infinity, NaN]) {
    expect(plan.session(n, 0)).toBeNull();
    expect(plan.batch({ topic: 'A', index: n })).toBeNull();
  }
  expect(plan.batch({ topic: 'a', index: 0 })).toBeNull();
  expect(plan.lookup('x')).toEqual(row('x'));
  expect(plan.lookup('missing')).toBeNull();
  expect(buildLearningPlan([]).session(0, 0)).toBeNull();
  expect(() => buildLearningPlan([row('x'), row('x')])).toThrow();
  expect(() => buildLearningPlan([row('x', ' ')])).toThrow();
  expect(() => buildLearningPlan([row('x', 'A', 'sentence', ' ')])).toThrow();
});
