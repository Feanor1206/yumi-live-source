import { expect, it } from 'vitest';
import type { components } from '@/api/generated/session';
import { createPlayerStore } from './store';

type Exercise = components['schemas']['Exercise'];
const exercise = (id: string, requeued = false): Exercise => ({
  exercise_id: id, type: 'multiple_choice', skill: 'recognize', concept_ids: [], prompt_lang: 'bi', answer_lang: 'vi', requeued,
});

const session = {
  session_id: 'lesson-session', kind: 'lesson', course_id: 'course', status: 'active',
  created_at: '2026-12-02T00:00:00Z', expires_at: '2026-12-03T00:00:00Z',
  exercises: [exercise('one'), exercise('two')], results: [],
} satisfies components['schemas']['Session'];

const result = {
  exercise_id: 'one', verdict: 'incorrect', grade: 1, progress: { answered: 1, total: 3 },
  requeued_exercise: exercise('one-again', true),
} satisfies components['schemas']['AnswerResult'];

it('appends a retry once and updates displayed server progress', () => {
  const store = createPlayerStore();
  store.getState().load(session);
  store.getState().answer(result);
  store.getState().answer(result);
  expect(store.getState().queue.map((item) => item.exercise_id)).toEqual(['one', 'two', 'one-again']);
  expect(store.getState().progress).toEqual({ answered: 1, total: 3 });
  store.getState().advance();
  const state = store.getState();
  expect(state.queue[state.index]?.exercise_id).toBe('two');
  expect(state.feedback).toBeNull();
});

it('resumes at the next unanswered exercise even if a retry is already present', () => {
  const store = createPlayerStore();
  store.getState().load({ ...session, results: [result], exercises: [...session.exercises, result.requeued_exercise] });
  const state = store.getState();
  expect(state.queue[state.index]?.exercise_id).toBe('two');
  expect(state.queue).toHaveLength(3);
});
