import { readAllDailyQuests } from '@/features/learn/daily-quests';
import { readToneStats } from '@/features/play/tones';
import { summarizeMastery, type MasterySummary, type Skill, type WordStrength } from './mastery';

const DAY_MS = 86_400_000;
const ISO_DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_WEEK_PATTERN = /^(\d{4})-W(\d{2})$/;

export const DEFAULT_HEATMAP_DAYS = 28;
export const FORECAST_WINDOW_DAYS = 7;
export const LOCAL_SPEAKING_BAR_GOAL = 10;

const FORECAST_OFFSETS: readonly ForecastDayOffset[] = [0, 1, 2, 3, 4, 5, 6];

export type XpHistoryDay = {
  day: string;
  xp: number;
  goal_met: boolean;
};

export type ActivityHeatmapLevel = 0 | 1 | 2 | 3 | 4;

export type ActivityHeatmapCell = {
  date: string;
  xp: number;
  goalMet: boolean;
  level: ActivityHeatmapLevel;
  isToday: boolean;
};

export type ActivityHeatmap = {
  cells: ActivityHeatmapCell[];
  activeDays: number;
  totalXp: number;
  maxXp: number;
  days: number;
  today: string;
};

export type ForecastDayOffset = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type ForecastBucket = {
  dayOffset: ForecastDayOffset;
  count: number;
  ratio: number;
};

export type FsrsForecast = {
  buckets: ForecastBucket[];
  maxCount: number;
  totalInWindow: number;
  dueNowCount: number;
  beyondWindow: number;
  totalCards: number;
};

export type FsrsSkillMetric = {
  skill: Skill;
  average: number | null;
  percent: number | null;
  source: 'fsrs';
};

export type LocalSpeakingMetric = {
  skill: 'speak_local';
  sessionsCount: number;
  ratio: number;
  source: 'local';
};

export type SkillBalance = {
  fsrs: readonly [FsrsSkillMetric, FsrsSkillMetric, FsrsSkillMetric];
  speaking: LocalSpeakingMetric;
  summary: MasterySummary;
  hasAnyData: boolean;
};

export type IsoWeekParts = {
  year: number;
  week: number;
};

function parseIsoDayUtc(value: string): number | null {
  const match = ISO_DAY_PATTERN.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year
    || check.getUTCMonth() !== month - 1
    || check.getUTCDate() !== day
  ) {
    return null;
  }
  return ms;
}

function formatIsoDayUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function resolveHeatmapToday(history: readonly XpHistoryDay[], today?: string): string {
  if (today && parseIsoDayUtc(today) !== null) return today.trim();
  let latestMs: number | null = null;
  for (const item of history) {
    const ms = parseIsoDayUtc(item.day);
    if (ms !== null && (latestMs === null || ms > latestMs)) {
      latestMs = ms;
    }
  }
  return latestMs !== null ? formatIsoDayUtc(latestMs) : formatIsoDayUtc(Date.now());
}

function intensityForXp(xp: number, goalMet: boolean, referenceMax: number): ActivityHeatmapLevel {
  if (xp <= 0) return 0;
  const ratio = xp / Math.max(referenceMax, 1);
  if (ratio >= 0.85) return 4;
  if (ratio >= 0.55 || goalMet) return 3;
  if (ratio >= 0.25) return 2;
  return 1;
}

export function buildActivityHeatmap(
  history: readonly XpHistoryDay[],
  today?: string,
  days: number = DEFAULT_HEATMAP_DAYS,
  dailyGoalXp?: number,
): ActivityHeatmap {
  const count = Math.max(1, Math.trunc(Number.isFinite(days) ? days : DEFAULT_HEATMAP_DAYS));
  const resolvedToday = resolveHeatmapToday(history, today);
  const todayMs = parseIsoDayUtc(resolvedToday) ?? Date.now();

  const byDay = new Map<string, { xp: number; goalMet: boolean }>();
  for (const entry of history) {
    const ms = parseIsoDayUtc(entry.day);
    if (ms === null) continue;
    const key = formatIsoDayUtc(ms);
    const xp = Number.isFinite(entry.xp) && entry.xp > 0 ? Math.round(entry.xp) : 0;
    const previous = byDay.get(key);
    if (previous) {
      byDay.set(key, {
        xp: previous.xp + xp,
        goalMet: previous.goalMet || Boolean(entry.goal_met),
      });
    } else {
      byDay.set(key, { xp, goalMet: Boolean(entry.goal_met) });
    }
  }

  const rawDays = Array.from({ length: count }, (_, index) => {
    const dayMs = todayMs - (count - 1 - index) * DAY_MS;
    const date = formatIsoDayUtc(dayMs);
    const found = byDay.get(date);
    return {
      date,
      xp: found?.xp ?? 0,
      goalMet: found?.goalMet ?? false,
      isToday: index === count - 1,
    };
  });

  let activeDays = 0;
  let totalXp = 0;
  let maxXp = 0;
  for (const item of rawDays) {
    if (item.xp > 0) activeDays += 1;
    totalXp += item.xp;
    if (item.xp > maxXp) maxXp = item.xp;
  }

  const goalScale = typeof dailyGoalXp === 'number' && Number.isFinite(dailyGoalXp) && dailyGoalXp > 0
    ? dailyGoalXp
    : 0;
  const referenceMax = Math.max(maxXp, goalScale, 1);

  const cells: ActivityHeatmapCell[] = rawDays.map((item) => ({
    ...item,
    level: intensityForXp(item.xp, item.goalMet, referenceMax),
  }));

  return {
    cells,
    activeDays,
    totalXp,
    maxXp,
    days: count,
    today: resolvedToday,
  };
}

export function buildFsrsForecast(
  words: readonly WordStrength[],
  now: number = Date.now(),
): FsrsForecast {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  let beyondWindow = 0;
  let totalCards = 0;

  for (const word of words) {
    for (const skill of word.skills) {
      const dueMs = Date.parse(skill.due);
      if (!Number.isFinite(dueMs)) continue;
      totalCards += 1;
      if (dueMs <= now) {
        counts[0] += 1;
      } else {
        const offset = Math.floor((dueMs - now) / DAY_MS);
        if (offset < FORECAST_WINDOW_DAYS) {
          counts[offset] += 1;
        } else {
          beyondWindow += 1;
        }
      }
    }
  }

  const maxCount = Math.max(0, ...counts);
  const buckets: ForecastBucket[] = FORECAST_OFFSETS.map((dayOffset) => {
    const count = counts[dayOffset] ?? 0;
    return {
      dayOffset,
      count,
      ratio: maxCount > 0 ? count / maxCount : 0,
    };
  });
  const totalInWindow = counts.reduce((sum, value) => sum + value, 0);

  return {
    buckets,
    maxCount,
    totalInWindow,
    dueNowCount: counts[0],
    beyondWindow,
    totalCards,
  };
}

export function readLocalSpeakingPracticeCount(userId?: string | null): number {
  const owner = userId?.trim() || 'local';
  let dailySpeaking = 0;

  const questMap = readAllDailyQuests();
  for (const [key, state] of Object.entries(questMap)) {
    const belongsToOwner = key.startsWith(`${owner}:`) || key.startsWith('local:');
    if (!belongsToOwner) continue;
    if (Number.isFinite(state.speaking) && state.speaking > 0) {
      dailySpeaking += Math.trunc(state.speaking);
    }
  }

  const toneStats = readToneStats(userId);
  const toneSessions = toneStats.sessionsCompleted > 0
    ? toneStats.sessionsCompleted
    : (toneStats.totalAttempts > 0 ? 1 : 0);

  return Math.max(dailySpeaking, toneSessions);
}

function toFsrsMetric(skill: Skill, average: number | null): FsrsSkillMetric {
  if (average === null || !Number.isFinite(average)) {
    return { skill, average: null, percent: null, source: 'fsrs' };
  }
  const clamped = Math.max(0, Math.min(1, average));
  return {
    skill,
    average: clamped,
    percent: Math.round(clamped * 100),
    source: 'fsrs',
  };
}

export function buildSkillBalance(
  words: readonly WordStrength[],
  options: { now?: number; localPracticeCount?: number; userId?: string | null } = {},
): SkillBalance {
  const summary = summarizeMastery(words, options.now);
  const fsrs: readonly [FsrsSkillMetric, FsrsSkillMetric, FsrsSkillMetric] = [
    toFsrsMetric('recognize', summary.meanRecognize),
    toFsrsMetric('produce', summary.meanProduce),
    toFsrsMetric('listen', summary.meanListen),
  ];

  const sessionsCount = options.localPracticeCount !== undefined
    ? Math.max(0, Math.trunc(Number.isFinite(options.localPracticeCount) ? options.localPracticeCount : 0))
    : readLocalSpeakingPracticeCount(options.userId);

  const speaking: LocalSpeakingMetric = {
    skill: 'speak_local',
    sessionsCount,
    ratio: sessionsCount > 0 ? Math.min(1, sessionsCount / LOCAL_SPEAKING_BAR_GOAL) : 0,
    source: 'local',
  };

  return {
    fsrs,
    speaking,
    summary,
    hasAnyData: summary.total > 0 || sessionsCount > 0,
  };
}

export function parseIsoWeek(week: string): IsoWeekParts | null {
  const match = ISO_WEEK_PATTERN.exec(week.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const weekNumber = Number(match[2]);
  if (!Number.isInteger(year) || !Number.isInteger(weekNumber) || weekNumber < 1 || weekNumber > 53) {
    return null;
  }
  return { year, week: weekNumber };
}
