import { resolveNotebookUserId } from '@/features/study/notebook-db';
import { toneLicense, toneSource } from './shadowing-clips';

export const TONE_IDS = ['ngang', 'huyen', 'sac', 'hoi', 'nga', 'nang'] as const;
export type ToneId = (typeof TONE_IDS)[number];

export type ToneCueKey =
  | 'cueLevel'
  | 'cueLow'
  | 'cueRising'
  | 'cueDipping'
  | 'cueCreaky'
  | 'cueHeavy';

export type TonePhonation = 'modal' | 'breathy' | 'dipping' | 'creaky' | 'glottal_stop';
export type ToneQuizMode = 'pairs' | 'all';

export type ToneSpec = {
  id: ToneId;
  nameVi: string;
  nameEn: string;
  /** Vowel used to display the tone mark. */
  diacriticMark: string;
  chaoContour: string;
  url: string;
  sourceUrl: string;
  licenseUrl: string;
  cueKey: ToneCueKey;
  phonation: TonePhonation;
  /** Pitch curve in a 120 × 64 SVG. Smaller y values mean higher pitch. */
  contourPath: string;
  /** Point where the voice catches or breaks. */
  glottalMark?: { x: number; y: number; kind: 'break' | 'stop' };
  /** Band under the curve for the breathy sound of huyền. */
  breathyBandPath?: string;
};

const NGANG_TONE: ToneSpec = {
  id: 'ngang',
  nameVi: 'Thanh ngang',
  nameEn: 'Level tone (ngang)',
  diacriticMark: 'a',
  chaoContour: '33',
  url: '/voice/dhn-tones/ngang.mp3',
  sourceUrl: toneSource('ngang'),
  licenseUrl: toneLicense,
  cueKey: 'cueLevel',
  phonation: 'modal',
  contourPath: 'M 14 28 C 46 28, 78 29, 106 30',
};

const HUYEN_TONE: ToneSpec = {
  id: 'huyen',
  nameVi: 'Thanh huyền',
  nameEn: 'Low falling (huyền)',
  diacriticMark: 'à',
  chaoContour: '21',
  url: '/voice/dhn-tones/huyen.mp3',
  sourceUrl: toneSource('huyen'),
  licenseUrl: toneLicense,
  cueKey: 'cueLow',
  phonation: 'breathy',
  contourPath: 'M 14 35 C 46 41, 78 46, 106 50',
  breathyBandPath: 'M 14 39 C 46 46, 78 52, 106 56',
};

const SAC_TONE: ToneSpec = {
  id: 'sac',
  nameVi: 'Thanh sắc',
  nameEn: 'High rising (sắc)',
  diacriticMark: 'á',
  chaoContour: '35',
  url: '/voice/dhn-tones/sac.mp3',
  sourceUrl: toneSource('sac'),
  licenseUrl: toneLicense,
  cueKey: 'cueRising',
  phonation: 'modal',
  contourPath: 'M 14 35 C 46 31, 76 20, 106 11',
};

const HOI_TONE: ToneSpec = {
  id: 'hoi',
  nameVi: 'Thanh hỏi',
  nameEn: 'Dipping (hỏi)',
  diacriticMark: 'ả',
  chaoContour: '313',
  url: '/voice/dhn-tones/hoi.mp3',
  sourceUrl: toneSource('hoi'),
  licenseUrl: toneLicense,
  cueKey: 'cueDipping',
  phonation: 'dipping',
  contourPath: 'M 14 32 C 40 48, 68 54, 106 37',
};

const NGA_TONE: ToneSpec = {
  id: 'nga',
  nameVi: 'Thanh ngã',
  nameEn: 'Creaky rising (ngã)',
  diacriticMark: 'ã',
  chaoContour: '3ʔ5',
  url: '/voice/dhn-tones/nga.mp3',
  sourceUrl: toneSource('nga'),
  licenseUrl: toneLicense,
  cueKey: 'cueCreaky',
  phonation: 'creaky',
  contourPath: 'M 14 32 C 30 35, 42 38, 49 39 M 65 34 C 80 24, 94 16, 106 11',
  glottalMark: { x: 57, y: 37, kind: 'break' },
};

const NANG_TONE: ToneSpec = {
  id: 'nang',
  nameVi: 'Thanh nặng',
  nameEn: 'Heavy glottalized (nặng)',
  diacriticMark: 'ạ',
  chaoContour: '32ʔ',
  url: '/voice/dhn-tones/nang.mp3',
  sourceUrl: toneSource('nang'),
  licenseUrl: toneLicense,
  cueKey: 'cueHeavy',
  phonation: 'glottal_stop',
  contourPath: 'M 14 36 C 36 44, 56 50, 74 54',
  glottalMark: { x: 74, y: 54, kind: 'stop' },
};

export const VIETNAMESE_TONES: readonly [ToneSpec, ToneSpec, ToneSpec, ToneSpec, ToneSpec, ToneSpec] = [
  NGANG_TONE,
  HUYEN_TONE,
  SAC_TONE,
  HOI_TONE,
  NGA_TONE,
  NANG_TONE,
];

export const TONE_BY_ID: Readonly<Record<ToneId, ToneSpec>> = {
  ngang: NGANG_TONE,
  huyen: HUYEN_TONE,
  sac: SAC_TONE,
  hoi: HOI_TONE,
  nga: NGA_TONE,
  nang: NANG_TONE,
};

/** Northern Vietnamese tone pairs that learners often confuse (Kirby). */
export const CONFUSABLE_TONE_PAIRS: readonly (readonly [ToneId, ToneId])[] = [
  ['hoi', 'nga'],
  ['huyen', 'nang'],
  ['sac', 'ngang'],
  ['hoi', 'nang'],
] as const;

export const TONE_CONFUSION_STORAGE_PREFIX = 'yumi:tone-confusion:v1:';
export const TONE_STATS_EVENT = 'yumi:tone-stats-updated';

export type ToneConfusionMatrix = Record<ToneId, Record<ToneId, number>>;

export type ToneStats = {
  version: 1;
  matrix: ToneConfusionMatrix;
  totalAttempts: number;
  totalCorrect: number;
  sessionsCompleted: number;
  updatedAt: string;
};

export type ToneQuizItem = {
  id: string;
  target: ToneId;
  options: ToneId[];
  pair?: readonly [ToneId, ToneId];
};

export type ToneQuizEvaluation = {
  itemId: string;
  target: ToneId;
  selected: ToneId;
  correct: boolean;
};

export type ToneQuizRound = {
  mode: ToneQuizMode;
  items: ToneQuizItem[];
  index: number;
  evaluations: ToneQuizEvaluation[];
  lastEvaluation: ToneQuizEvaluation | null;
  completed: boolean;
};

export type ToneRoundSummary = {
  total: number;
  correct: number;
  accuracy: number;
  missedPairs: Array<{ target: ToneId; selected: ToneId; count: number }>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isToneId(value: unknown): value is ToneId {
  return typeof value === 'string' && TONE_IDS.some((id) => id === value);
}

function createEmptyToneRow(): Record<ToneId, number> {
  return { ngang: 0, huyen: 0, sac: 0, hoi: 0, nga: 0, nang: 0 };
}

export function createEmptyToneMatrix(): ToneConfusionMatrix {
  return {
    ngang: createEmptyToneRow(),
    huyen: createEmptyToneRow(),
    sac: createEmptyToneRow(),
    hoi: createEmptyToneRow(),
    nga: createEmptyToneRow(),
    nang: createEmptyToneRow(),
  };
}

export function createEmptyToneStats(now: Date = new Date()): ToneStats {
  return {
    version: 1,
    matrix: createEmptyToneMatrix(),
    totalAttempts: 0,
    totalCorrect: 0,
    sessionsCompleted: 0,
    updatedAt: now.toISOString(),
  };
}

export function toneStatsStorageKey(userId?: string | null): string {
  return `${TONE_CONFUSION_STORAGE_PREFIX}${resolveNotebookUserId(userId)}`;
}

function sanitizeToneStats(raw: unknown): ToneStats {
  const empty = createEmptyToneStats();
  if (!isRecord(raw)) return empty;
  const matrix = createEmptyToneMatrix();
  let totalAttempts = 0;
  let totalCorrect = 0;

  if (isRecord(raw.matrix)) {
    for (const target of TONE_IDS) {
      const row = raw.matrix[target];
      if (!isRecord(row)) continue;
      for (const selected of TONE_IDS) {
        const val = row[selected];
        const count = typeof val === 'number' && Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
        matrix[target][selected] = count;
        totalAttempts += count;
        if (target === selected) totalCorrect += count;
      }
    }
  }

  const sessionsCompleted =
    typeof raw.sessionsCompleted === 'number'
    && Number.isFinite(raw.sessionsCompleted)
    && raw.sessionsCompleted > 0
      ? Math.floor(raw.sessionsCompleted)
      : 0;

  const updatedAt = typeof raw.updatedAt === 'string' && raw.updatedAt.trim()
    ? raw.updatedAt
    : empty.updatedAt;

  return {
    version: 1,
    matrix,
    totalAttempts,
    totalCorrect,
    sessionsCompleted,
    updatedAt,
  };
}

export function readToneStats(userId?: string | null): ToneStats {
  if (typeof window === 'undefined' || !window.localStorage) return createEmptyToneStats();
  try {
    const raw = window.localStorage.getItem(toneStatsStorageKey(userId));
    if (!raw) return createEmptyToneStats();
    return sanitizeToneStats(JSON.parse(raw));
  } catch {
    return createEmptyToneStats();
  }
}

export function writeToneStats(stats: ToneStats, userId?: string | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(toneStatsStorageKey(userId), JSON.stringify(stats));
  } catch {
    // Practice still works when the browser blocks storage.
  }
  window.dispatchEvent(new Event(TONE_STATS_EVENT));
}

export function subscribeToneStats(listener: () => void, userId?: string | null): () => void {
  if (typeof window === 'undefined') return () => {};
  const key = toneStatsStorageKey(userId);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === key) listener();
  };
  window.addEventListener(TONE_STATS_EVENT, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(TONE_STATS_EVENT, listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function recordToneAttempt(
  stats: ToneStats,
  target: ToneId,
  selected: ToneId,
  now: Date = new Date(),
): ToneStats {
  const matrix = createEmptyToneMatrix();
  for (const row of TONE_IDS) {
    for (const col of TONE_IDS) {
      matrix[row][col] = stats.matrix[row][col];
    }
  }
  matrix[target][selected] += 1;
  return {
    version: 1,
    matrix,
    totalAttempts: stats.totalAttempts + 1,
    totalCorrect: stats.totalCorrect + (target === selected ? 1 : 0),
    sessionsCompleted: stats.sessionsCompleted,
    updatedAt: now.toISOString(),
  };
}

export function recordToneSessionCompleted(stats: ToneStats, now: Date = new Date()): ToneStats {
  return {
    ...stats,
    sessionsCompleted: stats.sessionsCompleted + 1,
    updatedAt: now.toISOString(),
  };
}

export function pairConfusionCount(matrix: ToneConfusionMatrix, a: ToneId, b: ToneId): number {
  return (matrix[a]?.[b] ?? 0) + (matrix[b]?.[a] ?? 0);
}

export function toneErrorCount(matrix: ToneConfusionMatrix, tone: ToneId): number {
  let errors = 0;
  for (const selected of TONE_IDS) {
    if (selected !== tone) errors += matrix[tone]?.[selected] ?? 0;
  }
  return errors;
}

function pickWeighted<T>(
  entries: ReadonlyArray<{ item: T; weight: number }>,
  fallback: T,
  random: () => number,
): T {
  const totalWeight = entries.reduce((sum, entry) => sum + Math.max(0.01, entry.weight), 0);
  let roll = random() * totalWeight;
  for (const entry of entries) {
    roll -= Math.max(0.01, entry.weight);
    if (roll <= 0) return entry.item;
  }
  const last = entries.at(-1);
  return last ? last.item : fallback;
}

export function buildToneQuizRound(options: {
  mode: ToneQuizMode;
  length?: number;
  stats?: ToneStats;
  random?: () => number;
}): ToneQuizRound {
  const mode = options.mode;
  const length = Math.max(2, options.length ?? 8);
  const matrix = options.stats?.matrix ?? createEmptyToneMatrix();
  const random = options.random ?? Math.random;
  const items: ToneQuizItem[] = [];

  if (mode === 'pairs') {
    const defaultPair: readonly [ToneId, ToneId] = ['hoi', 'nga'];
    // Start with common Northern Vietnamese tone pairs.
    // Give extra weight to pairs this learner has mixed up.
    const pairPool: Array<{ pair: readonly [ToneId, ToneId]; baseWeight: number }> = CONFUSABLE_TONE_PAIRS.map(
      (pair, idx) => ({ pair, baseWeight: idx === 0 ? 3 : 2 }),
    );

    const pairKeys = new Set(pairPool.map(({ pair }) => [...pair].sort().join(':')));
    for (const [i, a] of TONE_IDS.entries()) {
      for (const b of TONE_IDS.slice(i + 1)) {
        const key = [a, b].sort().join(':');
        if (pairKeys.has(key)) continue;
        if (pairConfusionCount(matrix, a, b) > 0) {
          pairPool.push({ pair: [a, b], baseWeight: 1.5 });
          pairKeys.add(key);
        }
      }
    }

    let previousTarget: ToneId | null = null;
    for (let index = 0; index < length; index += 1) {
      const weighted = pairPool.map(({ pair, baseWeight }) => ({
        item: pair,
        weight: baseWeight + pairConfusionCount(matrix, pair[0], pair[1]) * 2.5,
      }));
      const chosenPair = pickWeighted(weighted, defaultPair, random);
      const [first, second] = chosenPair;

      // Favor the tone missed more often, but avoid asking for it
      // twice in a row when another choice is available.
      const firstErrors = toneErrorCount(matrix, first);
      const secondErrors = toneErrorCount(matrix, second);
      let target: ToneId;
      if (first === previousTarget) target = second;
      else if (second === previousTarget) target = first;
      else {
        target = pickWeighted(
          [
            { item: first, weight: 1 + firstErrors },
            { item: second, weight: 1 + secondErrors },
          ],
          first,
          random,
        );
      }
      previousTarget = target;

      const pairOptions: ToneId[] = random() < 0.5 ? [first, second] : [second, first];
      items.push({
        id: `pair:${index}:${first}:${second}:${target}`,
        target,
        options: pairOptions,
        pair: chosenPair,
      });
    }
  } else {
    // Cover each tone once, starting with the most missed.
    // Use the remaining slots for extra practice.
    const remaining: ToneId[] = [...TONE_IDS];
    const sequence: ToneId[] = [];
    while (remaining.length > 0 && sequence.length < length) {
      const fallback = remaining[0] ?? 'ngang';
      const weighted = remaining.map((tone) => ({
        item: tone,
        weight: 1 + toneErrorCount(matrix, tone) * 2,
      }));
      const picked = pickWeighted(weighted, fallback, random);
      sequence.push(picked);
      const idx = remaining.indexOf(picked);
      if (idx >= 0) remaining.splice(idx, 1);
    }

    while (sequence.length < length) {
      const last = sequence.at(-1);
      const candidates = TONE_IDS.filter((tone) => tone !== last);
      const picked = pickWeighted(
        candidates.map((tone) => ({ item: tone, weight: 1 + toneErrorCount(matrix, tone) * 2.5 })),
        candidates[0] ?? 'ngang',
        random,
      );
      sequence.push(picked);
    }

    for (const [index, target] of sequence.entries()) {
      items.push({
        id: `all:${index}:${target}`,
        target,
        options: [...TONE_IDS],
      });
    }
  }

  return {
    mode,
    items,
    index: 0,
    evaluations: [],
    lastEvaluation: null,
    completed: false,
  };
}

export function submitToneAnswer(round: ToneQuizRound, selected: ToneId): ToneQuizRound {
  if (round.completed || round.lastEvaluation) return round;
  const current = round.items[round.index];
  if (!current) return round;

  const evaluation: ToneQuizEvaluation = {
    itemId: current.id,
    target: current.target,
    selected,
    correct: current.target === selected,
  };
  return {
    ...round,
    evaluations: [...round.evaluations, evaluation],
    lastEvaluation: evaluation,
  };
}

export function advanceToneRound(round: ToneQuizRound): ToneQuizRound {
  if (round.completed) return round;
  const nextIndex = round.index + 1;
  if (nextIndex >= round.items.length) {
    return {
      ...round,
      index: round.items.length,
      lastEvaluation: null,
      completed: true,
    };
  }
  return {
    ...round,
    index: nextIndex,
    lastEvaluation: null,
  };
}

export function summarizeToneRound(round: ToneQuizRound): ToneRoundSummary {
  const total = round.evaluations.length;
  const correct = round.evaluations.filter((entry) => entry.correct).length;
  const missedMap = new Map<string, { target: ToneId; selected: ToneId; count: number }>();

  for (const entry of round.evaluations) {
    if (entry.correct) continue;
    const key = `${entry.target}->${entry.selected}`;
    const existing = missedMap.get(key);
    if (existing) existing.count += 1;
    else missedMap.set(key, { target: entry.target, selected: entry.selected, count: 1 });
  }

  return {
    total,
    correct,
    accuracy: total > 0 ? correct / total : 0,
    missedPairs: [...missedMap.values()].sort((a, b) => b.count - a.count),
  };
}
