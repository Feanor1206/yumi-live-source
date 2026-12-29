// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest';
import { DAILY_QUESTS_STORAGE_KEY } from '@/features/learn/daily-quests';
import { createEmptyToneMatrix, writeToneStats } from '@/features/play/tones';
import type { WordStrength } from './mastery';
import {
  buildActivityHeatmap,
  buildFsrsForecast,
  buildSkillBalance,
  LOCAL_SPEAKING_BAR_GOAL,
  parseIsoWeek,
  readLocalSpeakingPracticeCount,
} from './analytics';

const DAY_MS = 86_400_000;

function makeWord(conceptId: string, skills: WordStrength['skills']): WordStrength {
  return {
    concept_id: conceptId,
    last_review: '2026-12-04T00:00:00Z',
    skills,
  };
}

afterEach(() => {
  window.localStorage.clear();
});

describe('study analytics', () => {
  describe('buildActivityHeatmap', () => {
    it('builds 28 consecutive calendar days across month boundaries with intensity levels 0..4', () => {
      const heatmap = buildActivityHeatmap(
        [
          { day: '2026-11-20', xp: 5, goal_met: false },
          { day: '2026-11-25', xp: 15, goal_met: false },
          { day: '2026-12-01', xp: 20, goal_met: true },
          { day: '2026-12-05', xp: 40, goal_met: true },
        ],
        '2026-12-05',
        28,
        20,
      );

      expect(heatmap.cells).toHaveLength(28);
      expect(heatmap.cells[0]?.date).toBe('2026-11-08');
      expect(heatmap.cells[27]?.date).toBe('2026-12-05');
      expect(heatmap.cells[27]?.isToday).toBe(true);
      expect(heatmap.cells[0]?.isToday).toBe(false);
      expect(heatmap.activeDays).toBe(4);
      expect(heatmap.totalXp).toBe(80);
      expect(heatmap.maxXp).toBe(40);

      const levelByDate = new Map(heatmap.cells.map((cell) => [cell.date, cell.level]));
      expect(levelByDate.get('2026-11-08')).toBe(0);
      expect(levelByDate.get('2026-11-20')).toBe(1);
      expect(levelByDate.get('2026-11-25')).toBe(2);
      expect(levelByDate.get('2026-12-01')).toBe(3);
      expect(levelByDate.get('2026-12-05')).toBe(4);
    });

    it('merges duplicate dates and skips invalid days', () => {
      const empty = buildActivityHeatmap([], '2026-12-05', 28);
      expect(empty.cells).toHaveLength(28);
      expect(empty.activeDays).toBe(0);
      expect(empty.totalXp).toBe(0);
      expect(empty.cells.every((cell) => cell.level === 0)).toBe(true);

      const merged = buildActivityHeatmap(
        [
          { day: '2026-12-05', xp: 10, goal_met: false },
          { day: '2026-12-05', xp: 15, goal_met: true },
          { day: 'not-a-date', xp: 50, goal_met: true },
          { day: '2026-12-04', xp: -5, goal_met: false },
        ],
        '2026-12-05',
        7,
      );

      expect(merged.cells).toHaveLength(7);
      expect(merged.activeDays).toBe(1);
      expect(merged.totalXp).toBe(25);
      expect(merged.cells.at(-1)).toMatchObject({ date: '2026-12-05', xp: 25, goalMet: true, level: 4 });
      expect(merged.cells.at(-2)).toMatchObject({ date: '2026-12-04', xp: 0, level: 0 });
    });
  });

  describe('buildFsrsForecast', () => {
    it('buckets skill due timestamps across Due Now, Tomorrow, +2d..+6d, and beyondWindow', () => {
      const now = Date.parse('2026-12-05T12:00:00Z');
      const isoAt = (offsetHours: number) => new Date(now + offsetHours * 3_600_000).toISOString();

      const words: WordStrength[] = [
        makeWord('c-1', [
          { skill: 'recognize', retrievability: 0.7, stability_days: 5, due: isoAt(-24), reps: 2, lapses: 0 }, // overdue -> 0
          { skill: 'produce', retrievability: 0.6, stability_days: 3, due: isoAt(4), reps: 2, lapses: 0 }, // <24h -> 0
          { skill: 'listen', retrievability: 0.8, stability_days: 6, due: isoAt(26), reps: 2, lapses: 0 }, // Tomorrow -> 1
        ]),
        makeWord('c-2', [
          { skill: 'recognize', retrievability: 0.9, stability_days: 10, due: isoAt(48), reps: 3, lapses: 0 }, // +2d
          { skill: 'produce', retrievability: 0.85, stability_days: 12, due: isoAt(6 * 24 + 2), reps: 3, lapses: 0 }, // +6d
          { skill: 'listen', retrievability: 0.95, stability_days: 25, due: isoAt(9 * 24), reps: 4, lapses: 0 }, // beyond
        ]),
      ];

      const forecast = buildFsrsForecast(words, now);

      expect(forecast.buckets.map((bucket) => bucket.count)).toEqual([2, 1, 1, 0, 0, 0, 1]);
      expect(forecast.maxCount).toBe(2);
      expect(forecast.dueNowCount).toBe(2);
      expect(forecast.totalInWindow).toBe(5);
      expect(forecast.beyondWindow).toBe(1);
      expect(forecast.totalCards).toBe(6);
      expect(forecast.buckets[0]?.ratio).toBe(1);
      expect(forecast.buckets[1]?.ratio).toBe(0.5);
      expect(forecast.buckets[3]?.ratio).toBe(0);
    });

    it('handles empty word lists and ignores invalid due timestamps', () => {
      const forecast = buildFsrsForecast(
        [
          makeWord('c-bad', [
            { skill: 'recognize', retrievability: 0.8, stability_days: 5, due: 'invalid-ts', reps: 1, lapses: 0 },
          ]),
        ],
        Date.parse('2026-12-05T12:00:00Z'),
      );

      expect(forecast.totalCards).toBe(0);
      expect(forecast.maxCount).toBe(0);
      expect(forecast.buckets.every((bucket) => bucket.count === 0 && bucket.ratio === 0)).toBe(true);
    });
  });

  describe('buildSkillBalance', () => {
    it('computes honest FSRS averages for 3 skills and reads local voice/tone sessions separately', () => {
      const now = Date.parse('2026-12-05T12:00:00Z');
      const due = new Date(now + DAY_MS).toISOString();
      const words: WordStrength[] = [
        makeWord('c-1', [
          { skill: 'recognize', retrievability: 0.9, stability_days: 12, due, reps: 4, lapses: 0 },
          { skill: 'produce', retrievability: 0.5, stability_days: 3, due, reps: 3, lapses: 1 },
        ]),
        makeWord('c-2', [
          { skill: 'recognize', retrievability: 0.7, stability_days: 8, due, reps: 2, lapses: 0 },
          { skill: 'produce', retrievability: 0.7, stability_days: 7, due, reps: 2, lapses: 0 },
          { skill: 'listen', retrievability: 0.8, stability_days: 9, due, reps: 2, lapses: 0 },
        ]),
      ];

      window.localStorage.setItem(
        DAILY_QUESTS_STORAGE_KEY,
        JSON.stringify({
          'u-1:2026-12-04': { day: '2026-12-04', recall: 1, audio: 3, speaking: 2, updatedAt: 100 },
          'local:2026-12-05': { day: '2026-12-05', recall: 0, audio: 1, speaking: 1, updatedAt: 200 },
          'other-user:2026-12-05': { day: '2026-12-05', recall: 0, audio: 0, speaking: 9, updatedAt: 300 },
        }),
      );
      const matrix = createEmptyToneMatrix();
      matrix.hoi.hoi = 4;
      writeToneStats({
        version: 1,
        matrix,
        totalAttempts: 4,
        totalCorrect: 4,
        sessionsCompleted: 5,
        updatedAt: '2026-12-05T10:00:00Z',
      }, 'u-1');

      expect(readLocalSpeakingPracticeCount('u-1')).toBe(5);

      const balance = buildSkillBalance(words, { now, userId: 'u-1' });
      expect(balance.fsrs[0]).toEqual({ skill: 'recognize', average: 0.8, percent: 80, source: 'fsrs' });
      expect(balance.fsrs[1]).toEqual({ skill: 'produce', average: 0.6, percent: 60, source: 'fsrs' });
      expect(balance.fsrs[2]).toEqual({ skill: 'listen', average: 0.8, percent: 80, source: 'fsrs' });
      expect(balance.speaking).toEqual({
        skill: 'speak_local',
        sessionsCount: 5,
        ratio: 5 / LOCAL_SPEAKING_BAR_GOAL,
        source: 'local',
      });
      expect(balance.hasAnyData).toBe(true);
    });

    it('leaves FSRS scores unset until the learner studies a word', () => {
      const balance = buildSkillBalance([], { localPracticeCount: 0 });
      expect(balance.fsrs.every((item) => item.average === null && item.percent === null)).toBe(true);
      expect(balance.speaking).toEqual({
        skill: 'speak_local',
        sessionsCount: 0,
        ratio: 0,
        source: 'local',
      });
      expect(balance.hasAnyData).toBe(false);
    });
  });

  describe('parseIsoWeek', () => {
    it('parses valid ISO week strings and rejects malformed values', () => {
      expect(parseIsoWeek('2026-W49')).toEqual({ year: 2026, week: 49 });
      expect(parseIsoWeek('2026-W05')).toEqual({ year: 2026, week: 5 });
      expect(parseIsoWeek('2026-W00')).toBeNull();
      expect(parseIsoWeek('2026-W54')).toBeNull();
      expect(parseIsoWeek('2026-12-05')).toBeNull();
    });
  });
});
