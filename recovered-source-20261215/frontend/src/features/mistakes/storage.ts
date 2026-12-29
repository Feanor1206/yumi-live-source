import {
  awaitRequest,
  awaitTransaction,
  MISTAKES_COURSE_INDEX,
  MISTAKES_STORE,
  withNotebookStore,
} from '@/features/study/notebook-db';
import type { Correction } from '@/player/corrections';
import type { Mistake, MistakeCategory } from './mistakes';

export const mistakesKey = (userId: string, courseId: string) => ['mistakes', userId, courseId] as const;

const validCategories = new Set<string>([
  'diacritics', 'wordOrder', 'wordChoice', 'spelling', 'pronunciation', 'other',
]);
const validTypes = new Set<string>([
  'multiple_choice', 'match_pairs', 'word_bank', 'translate_typing', 'listen_type', 'speak',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isCorrection(value: unknown): value is Correction {
  if (!isRecord(value)) return false;
  return typeof value.answer === 'string'
    && (value.cue === undefined || typeof value.cue === 'string')
    && (value.audioUrl === undefined || typeof value.audioUrl === 'string');
}

function isCategory(value: unknown): value is MistakeCategory {
  return typeof value === 'string' && validCategories.has(value);
}

function isExerciseType(value: unknown): value is Mistake['type'] {
  return typeof value === 'string' && validTypes.has(value);
}

function isLang(value: unknown): value is Mistake['promptLang'] {
  return value === 'bi' || value === 'vi';
}

function isMistake(value: unknown): value is Mistake {
  if (!isRecord(value)) return false;
  return typeof value.sessionId === 'string'
    && typeof value.exerciseId === 'string'
    && isCategory(value.category)
    && isExerciseType(value.type)
    && (value.verdict === 'almost' || value.verdict === 'incorrect')
    && typeof value.recordedAt === 'number'
    && isLang(value.promptLang)
    && isLang(value.answerLang)
    && Array.isArray(value.corrections)
    && value.corrections.every(isCorrection);
}

export async function saveMistakes(userId: string, courseId: string, entries: Mistake[]): Promise<void> {
  if (!entries.length) return;
  await withNotebookStore(MISTAKES_STORE, 'readwrite', async (store, transaction) => {
    const done = awaitTransaction(transaction);
    for (const entry of entries) {
      const request = store.add({ ...entry, userId, courseId });
      request.onerror = (event) => {
        if (request.error?.name === 'ConstraintError') event.preventDefault();
      };
    }
    await done;
  });
}

export async function readMistakes(userId: string, courseId: string): Promise<Mistake[]> {
  return withNotebookStore(MISTAKES_STORE, 'readonly', async (store) => {
    const index = store.index(MISTAKES_COURSE_INDEX);
    const raw: unknown = await awaitRequest(index.getAll([userId, courseId]));
    const entries = Array.isArray(raw) ? raw.filter(isMistake) : [];
    return entries.sort((a, b) => b.recordedAt - a.recordedAt);
  });
}
