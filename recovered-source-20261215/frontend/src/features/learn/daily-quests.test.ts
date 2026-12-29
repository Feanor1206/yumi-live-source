// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DAILY_QUESTS_EVENT,
  DAILY_QUESTS_STORAGE_KEY,
  evaluateDailyQuests,
  markDailyQuestsCelebrated,
  readDailyQuestsState,
  recordDailyQuestProgress,
  subscribeDailyQuests,
} from './daily-quests';

describe('daily-quests engine', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('persists per-day progress in localStorage and dispatches sync events', () => {
    const listener = vi.fn();
    const onEvent = vi.fn();
    const unsubscribe = subscribeDailyQuests(listener);
    window.addEventListener(DAILY_QUESTS_EVENT, onEvent);

    try {
      const afterAudio = recordDailyQuestProgress('audio', 'user-1', { day: '2026-12-05' });
      expect(afterAudio).toMatchObject({ day: '2026-12-05', recall: 0, audio: 1, speaking: 0 });
      expect(listener).toHaveBeenCalledTimes(1);
      expect(onEvent).toHaveBeenCalledTimes(1);

      recordDailyQuestProgress('audio', 'user-1', { day: '2026-12-05', amount: 2 });
      recordDailyQuestProgress('recall', 'user-1', { day: '2026-12-05' });

      const readBack = readDailyQuestsState('user-1', '2026-12-05');
      expect(readBack).toMatchObject({ day: '2026-12-05', recall: 1, audio: 3, speaking: 0 });

      // Other days and other users remain isolated.
      expect(readDailyQuestsState('user-1', '2026-12-06')).toMatchObject({ recall: 0, audio: 0, speaking: 0 });
      expect(readDailyQuestsState('user-2', '2026-12-05')).toMatchObject({ recall: 0, audio: 0, speaking: 0 });
    } finally {
      unsubscribe();
      window.removeEventListener(DAILY_QUESTS_EVENT, onEvent);
    }
  });

  it('merges unscoped local drill progress into signed-in daily quest totals', () => {
    recordDailyQuestProgress('audio', undefined, { day: '2026-12-05', amount: 2 });
    recordDailyQuestProgress('audio', 'user-1', { day: '2026-12-05', amount: 1 });
    recordDailyQuestProgress('recall', undefined, { day: '2026-12-05' });

    expect(readDailyQuestsState('user-1', '2026-12-05')).toMatchObject({
      day: '2026-12-05',
      recall: 1,
      audio: 3,
      speaking: 0,
    });
  });

  it('checks the XP, recall and listening or speaking goals', () => {
    const partial = evaluateDailyQuests({
      xpToday: 10,
      dailyGoalXp: 20,
      state: { day: '2026-12-05', recall: 0, audio: 2, speaking: 0, updatedAt: 1 },
    });

    expect(partial.completedCount).toBe(0);
    expect(partial.allCompleted).toBe(false);
    expect(partial.quests[0]).toMatchObject({ id: 'xp', current: 10, target: 20, ratio: 0.5, completed: false });
    expect(partial.quests[1]).toMatchObject({ id: 'recall', current: 0, target: 1, ratio: 0, completed: false });
    expect(partial.quests[2]).toMatchObject({ id: 'audio', current: 2, target: 3, completed: false });
    expect(partial.quests[2].ratio).toBeCloseTo(2 / 3);

    // Speaking round immediately completes the listening/voice quest even with 0 audio clips.
    const completeBySpeaking = evaluateDailyQuests({
      xpToday: 25,
      dailyGoalXp: 20,
      state: { day: '2026-12-05', recall: 2, audio: 0, speaking: 1, updatedAt: 2 },
    });

    expect(completeBySpeaking.completedCount).toBe(3);
    expect(completeBySpeaking.allCompleted).toBe(true);
    expect(completeBySpeaking.quests.every((quest) => quest.completed && quest.ratio === 1)).toBe(true);
    expect(completeBySpeaking.quests[0].current).toBe(20);
    expect(completeBySpeaking.quests[1].current).toBe(1);
    expect(completeBySpeaking.quests[2].current).toBe(3);
  });

  it('records celebrated flag once per day and survives malformed storage', () => {
    window.localStorage.setItem(DAILY_QUESTS_STORAGE_KEY, '{not-json');
    expect(readDailyQuestsState('user-1', '2026-12-05')).toMatchObject({ recall: 0, audio: 0, speaking: 0 });

    markDailyQuestsCelebrated('user-1', '2026-12-05');
    expect(readDailyQuestsState('user-1', '2026-12-05').celebrated).toBe(true);
  });
});
