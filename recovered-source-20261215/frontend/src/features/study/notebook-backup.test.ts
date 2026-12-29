// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { isSoundEffectsEnabled, setSoundEffectsEnabled } from '@/features/audio/tactile-chimes';
import { DAILY_QUESTS_STORAGE_KEY, readAllDailyQuests, recordDailyQuestProgress } from '@/features/learn/daily-quests';
import { readMistakes, saveMistakes } from '@/features/mistakes/storage';
import type { Mistake } from '@/features/mistakes/mistakes';
import { readRecallBest, saveRecallBest } from '@/features/play/recall-storage';
import { createEmptyToneMatrix, readToneStats, writeToneStats } from '@/features/play/tones';
import { readMnemonics, readSavedWords, saveMnemonic, saveWord } from './mnemonics';
import { NOTEBOOK_DB_NAME } from './notebook-db';
import {
  exportNotebookBackup,
  importNotebookBackup,
  NOTEBOOK_BACKUP_VERSION,
  parseNotebookBackup,
  previewNotebookImport,
  readAllMistakesForUser,
  serializeNotebookBackup,
} from './notebook-backup';

type StoreSchema = {
  keyPath: string | string[];
  indexes: Map<string, string | string[]>;
  rows: Map<string, Record<string, unknown>>;
};

function keyOf(record: Record<string, unknown>, keyPath: string | string[]): string {
  if (Array.isArray(keyPath)) {
    return JSON.stringify(keyPath.map((field) => record[field]));
  }
  return JSON.stringify(record[keyPath]);
}

function createFakeIndexedDb() {
  let version = 0;
  const stores = new Map<string, StoreSchema>();

  function nameList(names: Iterable<string>): DOMStringList {
    const items = [...names];
    return {
      length: items.length,
      contains: (name: string) => items.includes(name),
      item: (index: number) => items[index] ?? null,
      [Symbol.iterator]: () => items[Symbol.iterator](),
    } as DOMStringList;
  }

  function makeStoreHandle(name: string, schema: StoreSchema): IDBObjectStore {
    function makeIndexHandle(indexPath: string | string[]): IDBIndex {
      return {
        getAll(query?: unknown) {
          const request = {} as IDBRequest<unknown[]>;
          queueMicrotask(() => {
            const target = JSON.stringify(query);
            const matches = [...schema.rows.values()].filter((row) => keyOf(row, indexPath) === target);
            Object.defineProperty(request, 'result', { value: matches, configurable: true });
            request.onsuccess?.(new Event('success'));
          });
          return request;
        },
      } as unknown as IDBIndex;
    }

    return {
      name,
      indexNames: nameList(schema.indexes.keys()),
      createIndex(indexName: string, keyPath: string | string[]) {
        schema.indexes.set(indexName, keyPath);
        return makeIndexHandle(keyPath);
      },
      index(indexName: string) {
        const indexPath = schema.indexes.get(indexName);
        if (!indexPath) throw new Error(`Unknown index ${indexName}`);
        return makeIndexHandle(indexPath);
      },
      openCursor() {
        const request = {} as IDBRequest<IDBCursorWithValue | null>;
        const values = [...schema.rows.values()].map((row) => structuredClone(row));
        let cursorIndex = 0;

        const emit = () => {
          queueMicrotask(() => {
            if (cursorIndex >= values.length) {
              Object.defineProperty(request, 'result', { value: null, configurable: true });
              request.onsuccess?.(new Event('success'));
              return;
            }
            const current = values[cursorIndex];
            const cursor = {
              value: current,
              continue() {
                cursorIndex += 1;
                emit();
              },
            } as unknown as IDBCursorWithValue;
            Object.defineProperty(request, 'result', { value: cursor, configurable: true });
            request.onsuccess?.(new Event('success'));
          });
        };

        emit();
        return request;
      },
      add(value: Record<string, unknown>) {
        const request = {} as IDBRequest;
        const k = keyOf(value, schema.keyPath);
        queueMicrotask(() => {
          if (schema.rows.has(k)) {
            Object.defineProperty(request, 'error', { value: new DOMException('Duplicate key', 'ConstraintError'), configurable: true });
            request.onerror?.(new Event('error'));
            return;
          }
          schema.rows.set(k, structuredClone(value));
          request.onsuccess?.(new Event('success'));
        });
        return request;
      },
      put(value: Record<string, unknown>) {
        const request = {} as IDBRequest;
        const k = keyOf(value, schema.keyPath);
        queueMicrotask(() => {
          schema.rows.set(k, structuredClone(value));
          request.onsuccess?.(new Event('success'));
        });
        return request;
      },
      delete(key: unknown) {
        const request = {} as IDBRequest;
        const k = JSON.stringify(key);
        queueMicrotask(() => {
          schema.rows.delete(k);
          request.onsuccess?.(new Event('success'));
        });
        return request;
      },
    } as unknown as IDBObjectStore;
  }

  function makeDb(): IDBDatabase {
    return {
      name: NOTEBOOK_DB_NAME,
      get version() {
        return version;
      },
      get objectStoreNames() {
        return nameList(stores.keys());
      },
      createObjectStore(name: string, options?: IDBObjectStoreParameters) {
        const keyPath = (options?.keyPath ?? 'id') as string | string[];
        const schema: StoreSchema = { keyPath, indexes: new Map(), rows: new Map() };
        stores.set(name, schema);
        return makeStoreHandle(name, schema);
      },
      transaction(storeName: string) {
        const schema = stores.get(storeName);
        if (!schema) throw new Error(`Missing object store ${storeName}`);
        const tx = {
          oncomplete: null as ((event: Event) => void) | null,
          onabort: null as ((event: Event) => void) | null,
          onerror: null as ((event: Event) => void) | null,
          error: null,
          objectStore: (name: string) => {
            const target = stores.get(name);
            if (!target) throw new Error(`Missing object store ${name}`);
            return makeStoreHandle(name, target);
          },
        } as unknown as IDBTransaction;
        queueMicrotask(() => {
          queueMicrotask(() => {
            tx.oncomplete?.(new Event('complete'));
          });
        });
        return tx;
      },
      close() {
        // no-op
      },
    } as unknown as IDBDatabase;
  }

  const factory = {
    open(_name: string, requestedVersion?: number) {
      const request = {} as IDBOpenDBRequest;
      const db = makeDb();
      queueMicrotask(() => {
        Object.defineProperty(request, 'result', { value: db, configurable: true });
        const nextVersion = requestedVersion ?? Math.max(version, 1);
        if (nextVersion > version) {
          version = nextVersion;
          const upgradeTx = {
            objectStore: (name: string) => {
              const target = stores.get(name);
              if (!target) throw new Error(`Missing store ${name}`);
              return makeStoreHandle(name, target);
            },
          } as unknown as IDBTransaction;
          Object.defineProperty(request, 'transaction', { value: upgradeTx, configurable: true });
          request.onupgradeneeded?.(new Event('upgradeneeded') as IDBVersionChangeEvent);
        }
        request.onsuccess?.(new Event('success'));
      });
      return request;
    },
  } as unknown as IDBFactory;

  return { factory, stores };
}

function sampleMistake(overrides: Partial<Mistake> = {}): Mistake {
  return {
    sessionId: 'sess-1',
    exerciseId: 'ex-1',
    category: 'spelling',
    type: 'translate_typing',
    verdict: 'incorrect',
    recordedAt: 1_700_000_000_000,
    promptLang: 'vi',
    answerLang: 'bi',
    corrections: [{ cue: 'nước', answer: 'wota' }],
    ...overrides,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe('Personal Study Notebook JSON Export / Import', () => {
  it('exports the current profile’s records and preferences across courses', async () => {
    const fake = createFakeIndexedDb();
    vi.stubGlobal('indexedDB', fake.factory);

    await saveMnemonic('u-1', { conceptId: 'food.wota', keyword: 'water', imagery: 'waves' }, 1000);
    await saveMnemonic('u-2', { conceptId: 'other', keyword: 'other', imagery: '' }, 1000);
    await saveWord('u-1', { conceptId: 'greet.halo', bi: 'halo', vi: 'xin chào', glossEn: 'hello' }, 2000);
    await saveMistakes('u-1', 'course-vibi', [sampleMistake({ exerciseId: 'ex-1', recordedAt: 3000 })]);
    await saveMistakes('u-1', 'course-bivi', [sampleMistake({ exerciseId: 'ex-2', recordedAt: 4000 })]);
    await saveMistakes('u-2', 'course-vibi', [sampleMistake({ exerciseId: 'ex-other', recordedAt: 5000 })]);

    recordDailyQuestProgress('recall', 'u-1', { day: '2026-12-05', amount: 2 });
    saveRecallBest('u-1', 'weak', 'productive', { accuracy: 0.9, longestUnassistedStreak: 4 }, 6000);
    const matrix = createEmptyToneMatrix();
    matrix.hoi.nga = 3;
    writeToneStats({
      version: 1,
      matrix,
      totalAttempts: 3,
      totalCorrect: 0,
      sessionsCompleted: 1,
      updatedAt: '2026-12-05T00:00:00Z',
    }, 'u-1');
    setSoundEffectsEnabled(false);

    const backup = await exportNotebookBackup('u-1', Date.parse('2026-12-05T12:00:00Z'));

    expect(backup.version).toBe(NOTEBOOK_BACKUP_VERSION);
    expect(backup.exportedAt).toBe('2026-12-05T12:00:00.000Z');
    expect(backup.mnemonics).toHaveLength(1);
    expect(backup.mnemonics[0]?.conceptId).toBe('food.wota');
    expect(backup.savedWords).toHaveLength(1);
    expect(backup.savedWords[0]?.conceptId).toBe('greet.halo');
    expect(backup.mistakes.map((m) => `${m.courseId}:${m.exerciseId}`)).toEqual([
      'course-bivi:ex-2',
      'course-vibi:ex-1',
    ]);
    expect(backup.prefs?.soundEffectsEnabled).toBe(false);
    expect(backup.prefs?.dailyQuests?.['u-1:2026-12-05']?.recall).toBe(2);
    expect(backup.prefs?.recallPersonalBests?.['weak:productive']?.bestAccuracy).toBe(0.9);
    expect(backup.prefs?.toneConfusionStats?.matrix.hoi.nga).toBe(3);

    const reparsed = parseNotebookBackup(serializeNotebookBackup(backup));
    expect(reparsed.ok).toBe(true);
  });

  it('rejects malformed JSON, unsupported schema versions, and invalid records with Zod', () => {
    expect(parseNotebookBackup('{bad json')).toEqual({ ok: false, error: 'INVALID_JSON' });

    const wrongVersion = parseNotebookBackup(JSON.stringify({
      version: 2,
      exportedAt: '2026-12-05T00:00:00Z',
      mnemonics: [],
      savedWords: [],
      mistakes: [],
    }));
    expect(wrongVersion.ok).toBe(false);
    if (!wrongVersion.ok) expect(wrongVersion.error).toBe('INVALID_SCHEMA');

    const badMistake = parseNotebookBackup(JSON.stringify({
      version: 1,
      exportedAt: '2026-12-05T00:00:00Z',
      mnemonics: [],
      savedWords: [],
      mistakes: [{
        courseId: 'c1',
        sessionId: 's1',
        exerciseId: 'e1',
        category: 'invented_category',
        type: 'translate_typing',
        verdict: 'incorrect',
        recordedAt: -10,
        promptLang: 'vi',
        answerLang: 'bi',
        corrections: [],
      }],
    }));
    expect(badMistake.ok).toBe(false);
    if (!badMistake.ok) expect(badMistake.error).toBe('INVALID_SCHEMA');
  });

  it('computes accurate dry-run diff and performs non-destructive timestamp-based merge on import', async () => {
    const fake = createFakeIndexedDb();
    vi.stubGlobal('indexedDB', fake.factory);

    await saveMnemonic('u-1', { conceptId: 'c-keep-local', keyword: 'local only', imagery: '' }, 5000);
    await saveMnemonic('u-1', { conceptId: 'c-newer-local', keyword: 'newer local', imagery: '' }, 9000);
    await saveMnemonic('u-1', { conceptId: 'c-older-local', keyword: 'old local', imagery: '' }, 1000);
    await saveWord('u-1', { conceptId: 'w-existing', bi: 'wota', vi: 'nước' }, 4000);
    await saveMistakes('u-1', 'course-vibi', [sampleMistake({ exerciseId: 'ex-existing', recordedAt: 5000 })]);

    saveRecallBest('u-1', 'weak', 'productive', { accuracy: 0.95, longestUnassistedStreak: 3 }, 4000);
    setSoundEffectsEnabled(true);

    const incomingParsed = parseNotebookBackup({
      version: 1,
      exportedAt: '2026-12-05T12:00:00Z',
      mnemonics: [
        { conceptId: 'c-newer-local', keyword: 'stale backup', imagery: '', updatedAt: 2000 }, // ignored (older)
        { conceptId: 'c-older-local', keyword: 'fresh backup', imagery: 'vivid', updatedAt: 8000 }, // updated (newer)
        { conceptId: 'c-brand-new', keyword: 'brand new', imagery: '', updatedAt: 3000 }, // added
      ],
      savedWords: [
        { conceptId: 'w-existing', bi: 'wota', vi: 'nước', savedAt: 3000 }, // unchanged
        { conceptId: 'w-added', bi: 'kakae', vi: 'đồ ăn', savedAt: 6000 }, // added
      ],
      mistakes: [
        { ...sampleMistake({ exerciseId: 'ex-existing', recordedAt: 5000 }), courseId: 'course-vibi' }, // unchanged
        { ...sampleMistake({ exerciseId: 'ex-new', recordedAt: 7000 }), courseId: 'course-vibi' }, // added
      ],
      prefs: {
        dailyQuests: {
          'u-1:2026-12-05': { day: '2026-12-05', recall: 1, audio: 3, speaking: 2, updatedAt: 7000 },
        },
        recallPersonalBests: {
          'weak:productive': { bestAccuracy: 0.8, bestUnassistedStreak: 7, completedRounds: 2, updatedAt: 7000 },
        },
        soundEffectsEnabled: false,
      },
    });
    expect(incomingParsed.ok).toBe(true);
    if (!incomingParsed.ok) return;

    const preview = await previewNotebookImport('u-1', incomingParsed.data);
    expect(preview.mnemonics).toEqual({ incoming: 3, added: 1, updated: 1, unchanged: 1 });
    expect(preview.savedWords).toEqual({ incoming: 2, added: 1, updated: 0, unchanged: 1 });
    expect(preview.mistakes).toEqual({ incoming: 2, added: 1, updated: 0, unchanged: 1 });
    expect(preview.hasPrefs).toBe(true);

    expect((await readMnemonics('u-1')).map((item) => item.conceptId)).toHaveLength(3);

    await importNotebookBackup('u-1', incomingParsed.data);

    const mnemonicsAfter = await readMnemonics('u-1');
    const byId = new Map(mnemonicsAfter.map((entry) => [entry.conceptId, entry]));
    expect(byId.size).toBe(4);
    expect(byId.get('c-keep-local')?.keyword).toBe('local only'); // non-destructive!
    expect(byId.get('c-newer-local')?.keyword).toBe('newer local'); // newer local preserved!
    expect(byId.get('c-older-local')?.keyword).toBe('fresh backup'); // newer backup applied!
    expect(byId.get('c-brand-new')?.keyword).toBe('brand new'); // new added!

    const savedAfter = await readSavedWords('u-1');
    expect(savedAfter.map((item) => item.conceptId).sort()).toEqual(['w-added', 'w-existing']);

    const mistakesAfter = await readMistakes('u-1', 'course-vibi');
    expect(mistakesAfter.map((item) => item.exerciseId)).toEqual(['ex-new', 'ex-existing']);
    expect(await readAllMistakesForUser('u-1')).toHaveLength(2);

    // Keep the best accuracy and longest streak independently.
    const best = readRecallBest('u-1', 'weak', 'productive');
    expect(best?.bestAccuracy).toBe(0.95);
    expect(best?.bestUnassistedStreak).toBe(7);
    expect(readAllDailyQuests()['u-1:2026-12-05']?.speaking).toBe(2);
    expect(window.localStorage.getItem(DAILY_QUESTS_STORAGE_KEY)).toBeTruthy();
    expect(isSoundEffectsEnabled()).toBe(false);
    expect(readToneStats('u-1').totalAttempts).toBe(0);
  });
});
