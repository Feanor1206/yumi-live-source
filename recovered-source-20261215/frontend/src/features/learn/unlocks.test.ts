import { expect, it } from 'vitest';
import { completedLessonIds, lessonStates, unitProgress } from './unlocks';

it('unlocks the first lesson and the successor across unit boundaries', () => {
  const units = [
    { id: 'unit-b', title: {}, position: 2, lessons: [{ id: 'three', title: {}, position: 1, concept_count: 2, has_tip: false }] },
    { id: 'unit-a', title: {}, position: 1, lessons: [
      { id: 'two', title: {}, position: 2, concept_count: 5, has_tip: true },
      { id: 'one', title: {}, position: 1, concept_count: 3, has_tip: false },
    ] },
  ];
  expect(Object.fromEntries(lessonStates(units, []))).toEqual({ one: 'available', two: 'locked', three: 'locked' });
  expect(Object.fromEntries(lessonStates(units, ['one', 'two']))).toEqual({ one: 'done', two: 'done', three: 'available' });
});

it('awards a passport stamp only after every published lesson in a nonempty unit is complete', () => {
  const empty = { id: 'empty', position: 3, title: {}, lessons: [] };
  const unit = { id: 'greetings', position: 1, title: {}, lessons: [
    { id: 'two', title: {}, position: 2, concept_count: 5, has_tip: true },
    { id: 'one', title: {}, position: 1, concept_count: 2, has_tip: false },
  ] };
  const units = [empty, unit];
  const first = lessonStates(units, ['one', 'lesson-from-another-course']);
  expect(unitProgress(unit, first)).toEqual({ done: 1, total: 2, locked: false, allDone: false, nextLessonId: 'two' });
  expect(unitProgress(empty, first)).toEqual({ done: 0, total: 0, locked: true, allDone: false, nextLessonId: undefined });
  const complete = lessonStates(units, ['one', 'two']);
  expect(unitProgress(unit, complete)).toEqual({ done: 2, total: 2, locked: false, allDone: true, nextLessonId: undefined });
});

it('uses positive completion counts only, without inferring completion from a row or a score', () => {
  const rows = [
    { lesson_id: 'one', times_completed: 0, best_accuracy: 1 },
    { lesson_id: 'two', times_completed: -1, best_accuracy: 1 },
    { lesson_id: 'three', times_completed: 1.5, best_accuracy: 1 },
    { lesson_id: 'four', times_completed: Number.POSITIVE_INFINITY, best_accuracy: 1 },
    { lesson_id: '', times_completed: 1, best_accuracy: 1 },
    { lesson_id: 'five', times_completed: 1, best_accuracy: 0 },
    { lesson_id: 'five', times_completed: 2, best_accuracy: 0.5 },
  ];
  expect(completedLessonIds(rows)).toEqual(new Set(['five']));
});

it('preserves replay after a gap but does not unlock another new lesson past it', () => {
  const lesson = (id: string, position: number) => ({ id, position, title: {}, concept_count: 1, has_tip: false });
  const earlier = { id: 'early', position: 3, title: {}, lessons: [lesson('b', 6), lesson('a', 2)] };
  const later = { id: 'late', position: 7, title: {}, lessons: [lesson('d', 9), lesson('c', 4)] };
  const last = { id: 'last', position: 9, title: {}, lessons: [lesson('e', 2)] };
  const units = [last, later, { id: 'empty', position: 1, title: {}, lessons: [] }, earlier];
  const snapshot = structuredClone(units);
  const order = ['a', 'b', 'c', 'd', 'e'];
  // Exercise all 32 histories, including discontinuous progress from a republished path.
  for (let mask = 0; mask < 32; mask++) {
    const done = order.filter((_, i) => mask & (1 << i));
    const states = lessonStates(units, ['unpublished', ...done, ...done]);
    expect([...states.keys()]).toEqual(order);
    const next = order.find(id => !done.includes(id));
    for (const id of order) {
      expect(states.get(id)).toBe(done.includes(id) ? 'done' : id === next ? 'available' : 'locked');
    }
    for (const unit of units) {
      const ids = unit.lessons.map(item => item.id);
      const replayable = ids.filter(id => done.includes(id)).length;
      const available = ids.find(id => id === next);
      expect(unitProgress(unit, states)).toEqual({
        done: replayable, total: ids.length, locked: !replayable && !available,
        allDone: ids.length > 0 && replayable === ids.length, nextLessonId: available,
      });
    }
  }
  expect(units).toEqual(snapshot);
  expect(lessonStates([], ['foreign']).size).toBe(0);
});
