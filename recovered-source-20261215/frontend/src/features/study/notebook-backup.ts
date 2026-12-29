import { z } from 'zod';
import { isSoundEffectsEnabled, setSoundEffectsEnabled } from '@/features/audio/tactile-chimes';
import {
  DAILY_QUESTS_EVENT,
  DAILY_QUESTS_STORAGE_KEY,
  readAllDailyQuests,
  type DailyQuestsDayState,
} from '@/features/learn/daily-quests';
import type { Mistake } from '@/features/mistakes/mistakes';
import type { RecallPersonalBest } from '@/features/play/recall-storage';
import {
  createEmptyToneMatrix,
  readToneStats,
  TONE_IDS,
  writeToneStats,
  type ToneStats,
} from '@/features/play/tones';
import {
  MAX_MNEMONIC_IMAGERY_LENGTH,
  MAX_MNEMONIC_KEYWORD_LENGTH,
  readMnemonics,
  readSavedWords,
  type MnemonicEntry,
  type SavedWordEntry,
} from './mnemonics';
import {
  awaitTransaction,
  MISTAKES_STORE,
  MNEMONICS_STORE,
  resolveNotebookUserId,
  SAVED_WORDS_STORE,
  withNotebookStore,
} from './notebook-db';

export const NOTEBOOK_BACKUP_VERSION = 1 as const;

const RECALL_BEST_PREFIX = 'yumi:recall-best:';

const correctionSchema = z.object({
  cue: z.string().max(400).optional(),
  answer: z.string().min(1).max(400),
  audioUrl: z.string().max(1000).optional(),
});

const backupMnemonicSchema = z.object({
  userId: z.string().max(128).optional(),
  conceptId: z.string().trim().min(1).max(160),
  keyword: z.string().max(MAX_MNEMONIC_KEYWORD_LENGTH * 2),
  imagery: z.string().max(MAX_MNEMONIC_IMAGERY_LENGTH * 2),
  updatedAt: z.number().finite().min(0),
});

const backupSavedWordSchema = z.object({
  userId: z.string().max(128).optional(),
  conceptId: z.string().trim().min(1).max(160),
  bi: z.string().trim().min(1).max(400),
  vi: z.string().trim().min(1).max(400),
  glossEn: z.string().max(400).optional(),
  audioUrl: z.string().max(1000).optional(),
  savedAt: z.number().finite().min(0),
});

const backupMistakeSchema = z.object({
  userId: z.string().max(128).optional(),
  courseId: z.string().trim().min(1).max(160),
  sessionId: z.string().trim().min(1).max(160),
  exerciseId: z.string().trim().min(1).max(160),
  category: z.enum(['diacritics', 'wordOrder', 'wordChoice', 'spelling', 'pronunciation', 'other']),
  type: z.enum(['multiple_choice', 'match_pairs', 'word_bank', 'translate_typing', 'listen_type', 'speak']),
  verdict: z.enum(['almost', 'incorrect']),
  recordedAt: z.number().finite().min(0),
  promptLang: z.enum(['bi', 'vi']),
  answerLang: z.enum(['bi', 'vi']),
  corrections: z.array(correctionSchema).max(50),
});

const dailyQuestDaySchema = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  recall: z.number().finite().min(0),
  audio: z.number().finite().min(0),
  speaking: z.number().finite().min(0),
  updatedAt: z.number().finite().min(0),
  celebrated: z.boolean().optional(),
});

const recallBestSchema = z.object({
  bestAccuracy: z.number().finite().min(0).max(1),
  bestUnassistedStreak: z.number().finite().min(0),
  completedRounds: z.number().finite().min(0),
  updatedAt: z.number().finite().min(0),
});

const toneRowSchema = z.object({
  ngang: z.number().finite().min(0),
  huyen: z.number().finite().min(0),
  sac: z.number().finite().min(0),
  hoi: z.number().finite().min(0),
  nga: z.number().finite().min(0),
  nang: z.number().finite().min(0),
});

const toneConfusionStatsSchema = z.object({
  version: z.literal(1),
  matrix: z.object({
    ngang: toneRowSchema,
    huyen: toneRowSchema,
    sac: toneRowSchema,
    hoi: toneRowSchema,
    nga: toneRowSchema,
    nang: toneRowSchema,
  }),
  totalAttempts: z.number().finite().min(0),
  totalCorrect: z.number().finite().min(0),
  sessionsCompleted: z.number().finite().min(0),
  updatedAt: z.string().min(1).max(64),
});

const notebookPrefsSchema = z.object({
  dailyQuests: z.record(z.string(), dailyQuestDaySchema).optional(),
  recallPersonalBests: z.record(z.string(), recallBestSchema).optional(),
  toneConfusionStats: toneConfusionStatsSchema.optional(),
  soundEffectsEnabled: z.boolean().optional(),
});

export const notebookBackupSchema = z.object({
  version: z.literal(NOTEBOOK_BACKUP_VERSION),
  exportedAt: z.string().min(1).max(64),
  mnemonics: z.array(backupMnemonicSchema).max(10_000),
  savedWords: z.array(backupSavedWordSchema).max(10_000),
  mistakes: z.array(backupMistakeSchema).max(25_000),
  prefs: notebookPrefsSchema.optional(),
});

export type StoredMistakeEntry = Mistake & {
  userId: string;
  courseId: string;
};

export type BackupMnemonic = z.infer<typeof backupMnemonicSchema>;
export type BackupSavedWord = z.infer<typeof backupSavedWordSchema>;
export type BackupMistake = z.infer<typeof backupMistakeSchema>;
export type NotebookBackupPrefs = z.infer<typeof notebookPrefsSchema>;
export type NotebookBackupV1 = z.infer<typeof notebookBackupSchema>;

export type ParseBackupResult =
  | { ok: true; data: NotebookBackupV1 }
  | { ok: false; error: 'INVALID_JSON' | 'INVALID_SCHEMA'; issues?: readonly z.core.$ZodIssue[] };

export type CollectionMergeDiff = {
  incoming: number;
  added: number;
  updated: number;
  unchanged: number;
};

export type NotebookImportDiff = {
  mnemonics: CollectionMergeDiff;
  savedWords: CollectionMergeDiff;
  mistakes: CollectionMergeDiff;
  totalIncoming: number;
  totalChanges: number;
  hasPrefs: boolean;
};

export type NotebookSnapshot = {
  mnemonics: MnemonicEntry[];
  savedWords: SavedWordEntry[];
  mistakes: StoredMistakeEntry[];
};

const VALID_CATEGORIES = new Set<string>([
  'diacritics', 'wordOrder', 'wordChoice', 'spelling', 'pronunciation', 'other',
]);
const VALID_TYPES = new Set<string>([
  'multiple_choice', 'match_pairs', 'word_bank', 'translate_typing', 'listen_type', 'speak',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isStoredMistake(value: unknown): value is StoredMistakeEntry {
  if (!isRecord(value)) return false;
  return typeof value.userId === 'string'
    && typeof value.courseId === 'string'
    && typeof value.sessionId === 'string'
    && typeof value.exerciseId === 'string'
    && typeof value.category === 'string'
    && VALID_CATEGORIES.has(value.category)
    && typeof value.type === 'string'
    && VALID_TYPES.has(value.type)
    && (value.verdict === 'almost' || value.verdict === 'incorrect')
    && typeof value.recordedAt === 'number'
    && (value.promptLang === 'bi' || value.promptLang === 'vi')
    && (value.answerLang === 'bi' || value.answerLang === 'vi')
    && Array.isArray(value.corrections);
}

function mistakeKey(item: Pick<BackupMistake, 'courseId' | 'sessionId' | 'exerciseId'>): string {
  return `${item.courseId}::${item.sessionId}::${item.exerciseId}`;
}

export async function readAllMistakesForUser(userId?: string | null): Promise<StoredMistakeEntry[]> {
  if (typeof indexedDB === 'undefined') return [];
  const owner = resolveNotebookUserId(userId);
  return withNotebookStore(MISTAKES_STORE, 'readonly', (store) => new Promise<StoredMistakeEntry[]>((resolve, reject) => {
    const matches: StoredMistakeEntry[] = [];
    const request = store.openCursor();
    request.onerror = () => reject(request.error ?? new Error('Failed to scan mistakes store'));
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        matches.sort((left, right) => right.recordedAt - left.recordedAt);
        resolve(matches);
        return;
      }
      const value: unknown = cursor.value;
      if (isStoredMistake(value) && value.userId === owner) {
        matches.push(value);
      }
      cursor.continue();
    };
  }));
}

async function readNotebookSnapshot(userId?: string | null): Promise<NotebookSnapshot> {
  if (typeof indexedDB === 'undefined') {
    return { mnemonics: [], savedWords: [], mistakes: [] };
  }
  const owner = resolveNotebookUserId(userId);
  const [mnemonics, savedWords, mistakes] = await Promise.all([
    readMnemonics(owner),
    readSavedWords(owner),
    readAllMistakesForUser(owner),
  ]);
  return { mnemonics, savedWords, mistakes };
}

function readRecallPersonalBests(owner: string): Record<string, RecallPersonalBest> {
  if (typeof localStorage === 'undefined') return {};
  const prefix = `${RECALL_BEST_PREFIX}${owner}:`;
  const results: Record<string, RecallPersonalBest> = {};
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key || !key.startsWith(prefix)) continue;
      const suffix = key.slice(prefix.length);
      if (!suffix) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      try {
        const parsed = recallBestSchema.safeParse(JSON.parse(raw));
        if (parsed.success) {
          results[suffix] = parsed.data;
        }
      } catch {
        // Ignore corrupted entries.
      }
    }
  } catch {
    return {};
  }
  return results;
}

function readToneConfusionStats(owner: string): ToneStats | undefined {
  const stats = readToneStats(owner);
  if (stats.totalAttempts === 0 && stats.sessionsCompleted === 0) return undefined;
  return stats;
}

function readUserDailyQuests(owner: string): Record<string, DailyQuestsDayState> {
  const all = readAllDailyQuests();
  const filtered: Record<string, DailyQuestsDayState> = {};
  for (const [key, state] of Object.entries(all)) {
    if (key.startsWith(`${owner}:`) || key.startsWith('local:')) {
      filtered[key] = state;
    }
  }
  return filtered;
}

export async function exportNotebookBackup(
  userId?: string | null,
  now: number = Date.now(),
): Promise<NotebookBackupV1> {
  const owner = resolveNotebookUserId(userId);
  const snapshot = await readNotebookSnapshot(owner);
  const dailyQuests = readUserDailyQuests(owner);
  const recallPersonalBests = readRecallPersonalBests(owner);
  const toneConfusionStats = readToneConfusionStats(owner);
  const soundEffectsEnabled = isSoundEffectsEnabled();

  const prefs: NotebookBackupPrefs = {
    ...(Object.keys(dailyQuests).length > 0 ? { dailyQuests } : {}),
    ...(Object.keys(recallPersonalBests).length > 0 ? { recallPersonalBests } : {}),
    ...(toneConfusionStats ? { toneConfusionStats } : {}),
    soundEffectsEnabled,
  };

  return {
    version: NOTEBOOK_BACKUP_VERSION,
    exportedAt: new Date(now).toISOString(),
    mnemonics: snapshot.mnemonics.map(({ conceptId, keyword, imagery, updatedAt }) => ({
      conceptId,
      keyword,
      imagery,
      updatedAt,
    })),
    savedWords: snapshot.savedWords.map(({ conceptId, bi, vi, glossEn, audioUrl, savedAt }) => ({
      conceptId,
      bi,
      vi,
      ...(glossEn ? { glossEn } : {}),
      ...(audioUrl ? { audioUrl } : {}),
      savedAt,
    })),
    mistakes: snapshot.mistakes.map(({
      courseId,
      sessionId,
      exerciseId,
      category,
      type,
      verdict,
      recordedAt,
      promptLang,
      answerLang,
      corrections,
    }) => ({
      courseId,
      sessionId,
      exerciseId,
      category,
      type,
      verdict,
      recordedAt,
      promptLang,
      answerLang,
      corrections,
    })),
    prefs,
  };
}

export function serializeNotebookBackup(backup: NotebookBackupV1): string {
  return `${JSON.stringify(backup, null, 2)}\n`;
}

export function parseNotebookBackup(raw: string | unknown): ParseBackupResult {
  let candidate: unknown = raw;
  if (typeof raw === 'string') {
    try {
      candidate = JSON.parse(raw);
    } catch {
      return { ok: false, error: 'INVALID_JSON' };
    }
  }

  const parsed = notebookBackupSchema.safeParse(candidate);
  if (!parsed.success) {
    return { ok: false, error: 'INVALID_SCHEMA', issues: parsed.error.issues };
  }

  return { ok: true, data: parsed.data };
}

function dedupeByNewest<T>(
  items: readonly T[],
  getKey: (item: T) => string,
  getTimestamp: (item: T) => number,
): Map<string, T> {
  const map = new Map<string, T>();
  for (const item of items) {
    const key = getKey(item);
    const existing = map.get(key);
    if (!existing || getTimestamp(item) > getTimestamp(existing)) {
      map.set(key, item);
    }
  }
  return map;
}

function computeCollectionDiff<TExisting, TIncoming>(
  existingItems: readonly TExisting[],
  incomingItems: readonly TIncoming[],
  getExistingKey: (item: TExisting) => string,
  getExistingTime: (item: TExisting) => number,
  getIncomingKey: (item: TIncoming) => string,
  getIncomingTime: (item: TIncoming) => number,
): { diff: CollectionMergeDiff; toWrite: TIncoming[] } {
  const existingMap = new Map<string, TExisting>();
  for (const item of existingItems) {
    existingMap.set(getExistingKey(item), item);
  }

  const dedupedIncoming = dedupeByNewest(incomingItems, getIncomingKey, getIncomingTime);
  let added = 0;
  let updated = 0;
  let unchanged = 0;
  const toWrite: TIncoming[] = [];

  for (const [key, incoming] of dedupedIncoming.entries()) {
    const existing = existingMap.get(key);
    if (!existing) {
      added += 1;
      toWrite.push(incoming);
    } else if (getIncomingTime(incoming) > getExistingTime(existing)) {
      updated += 1;
      toWrite.push(incoming);
    } else {
      unchanged += 1;
    }
  }

  return {
    diff: {
      incoming: dedupedIncoming.size,
      added,
      updated,
      unchanged,
    },
    toWrite,
  };
}

export function computeNotebookImportDiff(
  current: NotebookSnapshot,
  incoming: NotebookBackupV1,
): {
  diff: NotebookImportDiff;
  toWriteMnemonics: BackupMnemonic[];
  toWriteSavedWords: BackupSavedWord[];
  toWriteMistakes: BackupMistake[];
} {
  const mnemonicsPlan = computeCollectionDiff(
    current.mnemonics,
    incoming.mnemonics,
    (item) => item.conceptId,
    (item) => item.updatedAt,
    (item) => item.conceptId,
    (item) => item.updatedAt,
  );
  const savedWordsPlan = computeCollectionDiff(
    current.savedWords,
    incoming.savedWords,
    (item) => item.conceptId,
    (item) => item.savedAt,
    (item) => item.conceptId,
    (item) => item.savedAt,
  );
  const mistakesPlan = computeCollectionDiff(
    current.mistakes,
    incoming.mistakes,
    (item) => mistakeKey(item),
    (item) => item.recordedAt,
    (item) => mistakeKey(item),
    (item) => item.recordedAt,
  );

  const hasPrefs = Boolean(
    incoming.prefs
    && (
      (incoming.prefs.dailyQuests && Object.keys(incoming.prefs.dailyQuests).length > 0)
      || (incoming.prefs.recallPersonalBests && Object.keys(incoming.prefs.recallPersonalBests).length > 0)
      || Boolean(incoming.prefs.toneConfusionStats)
      || typeof incoming.prefs.soundEffectsEnabled === 'boolean'
    ),
  );

  const totalIncoming = mnemonicsPlan.diff.incoming + savedWordsPlan.diff.incoming + mistakesPlan.diff.incoming;
  const totalChanges = (
    mnemonicsPlan.diff.added + mnemonicsPlan.diff.updated
    + savedWordsPlan.diff.added + savedWordsPlan.diff.updated
    + mistakesPlan.diff.added + mistakesPlan.diff.updated
  );

  return {
    diff: {
      mnemonics: mnemonicsPlan.diff,
      savedWords: savedWordsPlan.diff,
      mistakes: mistakesPlan.diff,
      totalIncoming,
      totalChanges,
      hasPrefs,
    },
    toWriteMnemonics: mnemonicsPlan.toWrite,
    toWriteSavedWords: savedWordsPlan.toWrite,
    toWriteMistakes: mistakesPlan.toWrite,
  };
}

export async function previewNotebookImport(
  userId: string | null | undefined,
  backup: NotebookBackupV1,
): Promise<NotebookImportDiff> {
  const snapshot = await readNotebookSnapshot(userId);
  return computeNotebookImportDiff(snapshot, backup).diff;
}

function mergePrefsIntoLocalStorage(owner: string, prefs?: NotebookBackupPrefs): void {
  if (!prefs) return;

  if (typeof prefs.soundEffectsEnabled === 'boolean') {
    setSoundEffectsEnabled(prefs.soundEffectsEnabled);
  }

  if (typeof localStorage === 'undefined') return;

  if (prefs.dailyQuests && Object.keys(prefs.dailyQuests).length > 0) {
    try {
      const existingMap = readAllDailyQuests();
      const merged: Record<string, DailyQuestsDayState> = { ...existingMap };
      for (const [rawKey, incomingState] of Object.entries(prefs.dailyQuests)) {
        const separator = rawKey.lastIndexOf(':');
        const day = separator > 0 ? rawKey.slice(separator + 1) : incomingState.day;
        const targetKey = rawKey.startsWith('local:') ? `local:${day}` : `${owner}:${day}`;
        const existing = merged[targetKey];
        if (!existing) {
          merged[targetKey] = { ...incomingState, day };
        } else {
          merged[targetKey] = {
            day,
            recall: Math.max(existing.recall, incomingState.recall),
            audio: Math.max(existing.audio, incomingState.audio),
            speaking: Math.max(existing.speaking, incomingState.speaking),
            updatedAt: Math.max(existing.updatedAt, incomingState.updatedAt),
            ...(existing.celebrated || incomingState.celebrated ? { celebrated: true } : {}),
          };
        }
      }
      localStorage.setItem(DAILY_QUESTS_STORAGE_KEY, JSON.stringify(merged));
      if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
        window.dispatchEvent(new CustomEvent(DAILY_QUESTS_EVENT, { detail: { scope: owner, imported: true } }));
      }
    } catch {
      // Ignore storage failures.
    }
  }

  if (prefs.recallPersonalBests && Object.keys(prefs.recallPersonalBests).length > 0) {
    for (const [suffix, incomingBest] of Object.entries(prefs.recallPersonalBests)) {
      if (!suffix || suffix.includes('..')) continue;
      const key = `${RECALL_BEST_PREFIX}${owner}:${suffix}`;
      try {
        const raw = localStorage.getItem(key);
        const existingParsed = raw ? recallBestSchema.safeParse(JSON.parse(raw)) : null;
        const existing = existingParsed?.success ? existingParsed.data : null;
        const merged: RecallPersonalBest = existing
          ? {
            bestAccuracy: Math.max(existing.bestAccuracy, incomingBest.bestAccuracy),
            bestUnassistedStreak: Math.max(existing.bestUnassistedStreak, incomingBest.bestUnassistedStreak),
            completedRounds: Math.max(existing.completedRounds, incomingBest.completedRounds),
            updatedAt: Math.max(existing.updatedAt, incomingBest.updatedAt),
          }
          : incomingBest;
        localStorage.setItem(key, JSON.stringify(merged));
      } catch {
        // Ignore storage failures.
      }
    }
  }

  if (prefs.toneConfusionStats) {
    const existing = readToneStats(owner);
    const incoming = prefs.toneConfusionStats;
    const matrix = createEmptyToneMatrix();
    let totalAttempts = 0;
    let totalCorrect = 0;

    for (const row of TONE_IDS) {
      for (const col of TONE_IDS) {
        const count = Math.max(existing.matrix[row][col], Math.floor(incoming.matrix[row][col]));
        matrix[row][col] = count;
        totalAttempts += count;
        if (row === col) totalCorrect += count;
      }
    }

    const existingTs = Date.parse(existing.updatedAt);
    const incomingTs = Date.parse(incoming.updatedAt);
    const updatedAt = Number.isFinite(incomingTs) && (!Number.isFinite(existingTs) || incomingTs >= existingTs)
      ? incoming.updatedAt
      : existing.updatedAt;

    writeToneStats({
      version: 1,
      matrix,
      totalAttempts,
      totalCorrect,
      sessionsCompleted: Math.max(existing.sessionsCompleted, Math.floor(incoming.sessionsCompleted)),
      updatedAt,
    }, owner);
  }
}

export async function importNotebookBackup(
  userId: string | null | undefined,
  backup: NotebookBackupV1,
): Promise<NotebookImportDiff> {
  const owner = resolveNotebookUserId(userId);
  const snapshot = await readNotebookSnapshot(owner);
  const plan = computeNotebookImportDiff(snapshot, backup);

  if (typeof indexedDB !== 'undefined') {
    if (plan.toWriteMnemonics.length > 0) {
      await withNotebookStore(MNEMONICS_STORE, 'readwrite', async (store, transaction) => {
        const done = awaitTransaction(transaction);
        for (const item of plan.toWriteMnemonics) {
          const keyword = item.keyword.trim().slice(0, MAX_MNEMONIC_KEYWORD_LENGTH).trim();
          const imagery = item.imagery.trim().slice(0, MAX_MNEMONIC_IMAGERY_LENGTH).trim();
          if (!keyword && !imagery) continue;
          const record: MnemonicEntry = {
            userId: owner,
            conceptId: item.conceptId,
            keyword,
            imagery,
            updatedAt: item.updatedAt,
          };
          store.put(record);
        }
        await done;
      });
    }

    if (plan.toWriteSavedWords.length > 0) {
      await withNotebookStore(SAVED_WORDS_STORE, 'readwrite', async (store, transaction) => {
        const done = awaitTransaction(transaction);
        for (const item of plan.toWriteSavedWords) {
          const record: SavedWordEntry = {
            userId: owner,
            conceptId: item.conceptId,
            bi: item.bi,
            vi: item.vi,
            ...(item.glossEn?.trim() ? { glossEn: item.glossEn.trim() } : {}),
            ...(item.audioUrl?.trim() ? { audioUrl: item.audioUrl.trim() } : {}),
            savedAt: item.savedAt,
          };
          store.put(record);
        }
        await done;
      });
    }

    if (plan.toWriteMistakes.length > 0) {
      await withNotebookStore(MISTAKES_STORE, 'readwrite', async (store, transaction) => {
        const done = awaitTransaction(transaction);
        for (const item of plan.toWriteMistakes) {
          const record: StoredMistakeEntry = {
            userId: owner,
            courseId: item.courseId,
            sessionId: item.sessionId,
            exerciseId: item.exerciseId,
            category: item.category,
            type: item.type,
            verdict: item.verdict,
            recordedAt: item.recordedAt,
            promptLang: item.promptLang,
            answerLang: item.answerLang,
            corrections: item.corrections,
          };
          store.put(record);
        }
        await done;
      });
    }
  }

  mergePrefsIntoLocalStorage(owner, backup.prefs);
  return plan.diff;
}
