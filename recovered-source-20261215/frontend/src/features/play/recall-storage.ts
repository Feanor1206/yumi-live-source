import type { RecallDirection, RecallSource } from './recall-deck';

export type RecallPersonalBest = {
  bestAccuracy: number;
  bestUnassistedStreak: number;
  completedRounds: number;
  updatedAt: number;
};

export type RecallScoreSnapshot = {
  accuracy: number;
  longestUnassistedStreak: number;
};

function recallBestStorageKey(userId: string, source: RecallSource, direction: RecallDirection): string {
  return `yumi:recall-best:${userId || 'guest'}:${source}:${direction}`;
}

export function readRecallBest(
  userId: string,
  source: RecallSource,
  direction: RecallDirection,
): RecallPersonalBest | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(recallBestStorageKey(userId, source, direction));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const bestAccuracy = 'bestAccuracy' in parsed && typeof parsed.bestAccuracy === 'number'
      ? parsed.bestAccuracy
      : null;
    const bestUnassistedStreak = 'bestUnassistedStreak' in parsed && typeof parsed.bestUnassistedStreak === 'number'
      ? parsed.bestUnassistedStreak
      : null;
    const completedRounds = 'completedRounds' in parsed && typeof parsed.completedRounds === 'number'
      ? parsed.completedRounds
      : null;
    const updatedAt = 'updatedAt' in parsed && typeof parsed.updatedAt === 'number'
      ? parsed.updatedAt
      : null;
    if (bestAccuracy === null || bestUnassistedStreak === null || completedRounds === null || updatedAt === null) {
      return null;
    }
    return { bestAccuracy, bestUnassistedStreak, completedRounds, updatedAt };
  } catch {
    return null;
  }
}

export function saveRecallBest(
  userId: string,
  source: RecallSource,
  direction: RecallDirection,
  report: RecallScoreSnapshot,
  now: number = Date.now(),
): RecallPersonalBest | null {
  if (typeof localStorage === 'undefined') return null;
  const previous = readRecallBest(userId, source, direction);
  const next: RecallPersonalBest = {
    bestAccuracy: Math.max(previous?.bestAccuracy ?? 0, report.accuracy),
    bestUnassistedStreak: Math.max(previous?.bestUnassistedStreak ?? 0, report.longestUnassistedStreak),
    completedRounds: (previous?.completedRounds ?? 0) + 1,
    updatedAt: now,
  };
  try {
    localStorage.setItem(recallBestStorageKey(userId, source, direction), JSON.stringify(next));
    return next;
  } catch {
    return null;
  }
}
