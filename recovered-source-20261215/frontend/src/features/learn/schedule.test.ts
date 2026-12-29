import { describe, expect, it } from 'vitest';
import type { components } from '@/api/generated/session';
import { buildWeekDays, dailyGoalOptions } from './schedule';
import { indexSessionExercises } from './session-hooks';

const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

describe('learn schedule and session helpers', () => {
  it('exposes the four contract daily XP goals', () => {
    expect(dailyGoalOptions).toEqual([10, 20, 30, 50]);
  });

  it('builds a Monday-to-Sunday strip and marks completed days from history or streak flag', () => {
    const days = buildWeekDays(
      labels,
      '2026-12-06',
      [{ day: '2026-11-30', xp: 15, goal_met: false }, { day: '2026-12-03', xp: 0, goal_met: false }],
      true,
    );
    expect(days.map(({ date }) => date)).toEqual([
      '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06',
    ]);
    expect(days[0]).toMatchObject({ date: '2026-11-30', isToday: false, completed: true });
    expect(days[3]).toMatchObject({ date: '2026-12-03', isToday: false, completed: false });
    expect(days[6]).toMatchObject({ date: '2026-12-06', isToday: true, completed: true });
  });

  it('falls back safely instead of throwing when todayIso is invalid or rolls over', () => {
    for (const invalid of ['', 'not-a-date', '2026-02-31']) {
      const days = buildWeekDays(labels, invalid, undefined, false);
      expect(days).toHaveLength(7);
      expect(days.filter((day) => day.isToday)).toHaveLength(1);
    }
  });

  it('indexes both original and requeued exercises from session results for reload mistake capture', () => {
    const original: components['schemas']['Exercise'] = {
      exercise_id: 'ex-1', type: 'translate_typing', skill: 'produce',
      concept_ids: ['c-1'], prompt_lang: 'vi', answer_lang: 'bi', requeued: false,
    };
    const retry: components['schemas']['Exercise'] = {
      ...original, exercise_id: 'ex-1-retry', requeued: true,
    };
    const indexed = indexSessionExercises({
      exercises: [original],
      results: [{
        exercise_id: 'ex-1', verdict: 'incorrect', grade: 1,
        progress: { answered: 1, total: 2 }, requeued_exercise: retry,
      }],
    });
    expect(indexed.get('ex-1')).toBe(original);
    expect(indexed.get('ex-1-retry')).toBe(retry);
  });
});
