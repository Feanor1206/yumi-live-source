import { createStore } from 'zustand/vanilla';
import type { components } from '@/api/generated/session';

export type Exercise = components['schemas']['Exercise'];
export type AnswerResult = components['schemas']['AnswerResult'];
export type ActiveSession = components['schemas']['Session'];
export type ResponseValue = components['schemas']['SubmitAnswerRequest']['response'];

type Player = {
  queue: Exercise[];
  index: number;
  feedback: AnswerResult | null;
  progress: AnswerResult['progress'];
  load: (session: ActiveSession) => void;
  answer: (result: AnswerResult) => void;
  advance: () => void;
};

function appendRetry(queue: Exercise[], retry: Exercise | null | undefined) {
  return retry && !queue.some((item) => item.exercise_id === retry.exercise_id) ? [...queue, retry] : queue;
}

export function createPlayerStore() {
  return createStore<Player>((set) => ({
    queue: [], index: 0, feedback: null, progress: { answered: 0, total: 0 },
    load: (session) => {
      const queue = session.results.reduce((items, result) => appendRetry(items, result.requeued_exercise), session.exercises);
      const answered = new Set(session.results.map((result) => result.exercise_id));
      const active = queue.findIndex((exercise) => !answered.has(exercise.exercise_id));
      set({ queue, index: active < 0 ? queue.length : active, feedback: null,
        progress: session.results.at(-1)?.progress ?? { answered: 0, total: queue.length } });
    },
    answer: (result) => set((state) => {
      if (state.feedback || state.queue[state.index]?.exercise_id !== result.exercise_id) return state;
      return { queue: appendRetry(state.queue, result.requeued_exercise), feedback: result, progress: result.progress };
    }),
    advance: () => set((state) => state.feedback ? { index: state.index + 1, feedback: null } : state),
  }));
}
