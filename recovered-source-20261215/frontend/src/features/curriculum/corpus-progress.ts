// Bump the key when a new corpus release changes its opaque ID set.
export const CORPUS_PROGRESS_KEY = 'yumi.corpus-training.v1';
export const SESSION_SIZE = 6;
const MAX_PROGRESS = 9_399;
const DAY = 86_400_000;
const INTERVALS = [1, 3, 7, 14, 30] as const;

type Grade = 'again' | 'remembered';
export type ScheduledItem = Readonly<{ step: number; due: number }>;
export type LearningProgress = Readonly<Record<string, ScheduledItem>>;

function isId(id: string): boolean {
  return /^p-[0-9a-f]{24}$/.test(id);
}

export function trainingDay(now = Date.now()): number {
  return Math.floor(now / DAY);
}

export function parseCorpusProgress(json: string): LearningProgress {
  if (json.length > 2_200_000) return {};
  try {
    const value: unknown = JSON.parse(json);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).slice(0, MAX_PROGRESS).filter(([id, item]) =>
      isId(id) && item !== null && typeof item === 'object'
      && Number.isInteger(item.step) && item.step >= 0 && item.step <= INTERVALS.length
      && Number.isSafeInteger(item.due) && item.due >= 0 && item.due <= 200_000,
    ).map(([id, item]) => [id, { step: item.step, due: item.due }]));
  } catch {
    return {};
  }
}

export function gradeCorpusItem(progress: LearningProgress, id: string, grade: Grade, day: number): LearningProgress {
  if (!isId(id) || !Number.isSafeInteger(day) || day < 0 || day > 199_900) return progress;
  if (!Object.hasOwn(progress, id) && Object.keys(progress).length >= MAX_PROGRESS) return progress;
  const last = Object.hasOwn(progress, id) ? progress[id] : undefined;
  if (last && last.due > day) return progress; // one scheduling update per item/day
  const step = grade === 'again' ? 0 : Math.min((last?.step ?? 0) + 1, INTERVALS.length);
  return { ...progress, [id]: { step, due: day + (INTERVALS[Math.max(0, step - 1)] ?? 1) } };
}

export function dueCorpusIds(progress: LearningProgress, day: number, limit = SESSION_SIZE): string[] {
  return Object.entries(progress)
    .filter(([, state]) => state.due <= day)
    .sort(([left, a], [right, b]) => a.due - b.due || (left < right ? -1 : Number(left > right)))
    .slice(0, Math.max(0, Math.min(SESSION_SIZE, Math.trunc(limit))))
    .map(([id]) => id);
}
