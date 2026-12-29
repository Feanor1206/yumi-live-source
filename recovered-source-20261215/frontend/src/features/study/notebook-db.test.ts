import { afterEach, describe, expect, it, vi } from 'vitest';
import { readMistakes, saveMistakes } from '@/features/mistakes/storage';
import type { Mistake } from '@/features/mistakes/mistakes';
import {
  deleteMnemonic,
  deleteSavedWord,
  formatMnemonicHint,
  indexMnemonicsByConcept,
  MAX_MNEMONIC_IMAGERY_LENGTH,
  MAX_MNEMONIC_KEYWORD_LENGTH,
  normalizeMnemonicInput,
  readMnemonics,
  readSavedWords,
  saveMnemonic,
  saveWord,
} from './mnemonics';
import {
  GUEST_USER_ID,
  MISTAKES_COURSE_INDEX,
  MISTAKES_STORE,
  MNEMONICS_STORE,
  MNEMONICS_USER_INDEX,
  NOTEBOOK_DB_NAME,
  NOTEBOOK_DB_VERSION,
  openNotebookDb,
  resolveNotebookUserId,
  SAVED_WORDS_STORE,
  SAVED_WORDS_USER_INDEX,
} from './notebook-db';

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

function createFakeIndexedDb(initialVersion = 0, seedStores?: Map<string, StoreSchema>) {
  let version = initialVersion;
  const stores = seedStores ?? new Map<string, StoreSchema>();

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
        // no-op for in-memory fake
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

  return { factory, stores, getVersion: () => version };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('yumi-notebook IndexedDB v1 -> v2 upgrade and storage', () => {
  it('keeps old mistakes when adding the new notebook stores', async () => {
    const legacyMistake: Mistake & { userId: string; courseId: string } = {
      userId: 'user-1',
      courseId: 'course-vibi',
      sessionId: 'sess-1',
      exerciseId: 'ex-1',
      category: 'diacritics',
      type: 'translate_typing',
      verdict: 'almost',
      recordedAt: 1_700_000_000_000,
      promptLang: 'bi',
      answerLang: 'vi',
      corrections: [{ cue: 'halo', answer: 'xin chào' }],
    };

    const legacySchema: StoreSchema = {
      keyPath: ['userId', 'courseId', 'sessionId', 'exerciseId'],
      indexes: new Map([[MISTAKES_COURSE_INDEX, ['userId', 'courseId']]]),
      rows: new Map([[keyOf(legacyMistake, ['userId', 'courseId', 'sessionId', 'exerciseId']), legacyMistake]]),
    };
    const fake = createFakeIndexedDb(1, new Map([[MISTAKES_STORE, legacySchema]]));
    vi.stubGlobal('indexedDB', fake.factory);

    const db = await openNotebookDb();
    expect(fake.getVersion()).toBe(NOTEBOOK_DB_VERSION);
    expect(db.objectStoreNames.contains(MISTAKES_STORE)).toBe(true);
    expect(db.objectStoreNames.contains(MNEMONICS_STORE)).toBe(true);
    expect(db.objectStoreNames.contains(SAVED_WORDS_STORE)).toBe(true);
    expect(fake.stores.get(MNEMONICS_STORE)?.indexes.has(MNEMONICS_USER_INDEX)).toBe(true);
    expect(fake.stores.get(SAVED_WORDS_STORE)?.indexes.has(SAVED_WORDS_USER_INDEX)).toBe(true);
    db.close();

    const existing = await readMistakes('user-1', 'course-vibi');
    expect(existing).toHaveLength(1);
    expect(existing[0]).toMatchObject({ sessionId: 'sess-1', exerciseId: 'ex-1', category: 'diacritics' });

    await saveMistakes('user-1', 'course-vibi', [
      legacyMistake,
      { ...legacyMistake, exerciseId: 'ex-2', recordedAt: 1_700_000_100_000 },
    ]);
    const afterSave = await readMistakes('user-1', 'course-vibi');
    expect(afterSave.map((item) => item.exerciseId)).toEqual(['ex-2', 'ex-1']);
  });

  it('validates, saves, updates, and deletes personal mnemonics and saved words', async () => {
    const fake = createFakeIndexedDb(0);
    vi.stubGlobal('indexedDB', fake.factory);

    expect(resolveNotebookUserId(undefined)).toBe(GUEST_USER_ID);
    expect(resolveNotebookUserId('  ')).toBe(GUEST_USER_ID);
    expect(resolveNotebookUserId('learner-7')).toBe('learner-7');

    const longKeyword = 'k'.repeat(MAX_MNEMONIC_KEYWORD_LENGTH + 25);
    const longImagery = 'i'.repeat(MAX_MNEMONIC_IMAGERY_LENGTH + 40);
    const normalized = normalizeMnemonicInput({ conceptId: 'food.wota', keyword: `  ${longKeyword}  `, imagery: ` ${longImagery} ` });
    expect(normalized?.keyword).toHaveLength(MAX_MNEMONIC_KEYWORD_LENGTH);
    expect(normalized?.imagery).toHaveLength(MAX_MNEMONIC_IMAGERY_LENGTH);
    expect(normalizeMnemonicInput({ conceptId: 'food.wota', keyword: '   ', imagery: '' })).toBeNull();

    const first = await saveMnemonic('learner-7', {
      conceptId: 'people.pikinini',
      keyword: 'pick a mini',
      imagery: 'A tiny child picking up a mini coconut on the beach',
    }, 100);
    expect(first).toMatchObject({ userId: 'learner-7', conceptId: 'people.pikinini', keyword: 'pick a mini' });
    expect(formatMnemonicHint(first!)).toBe('pick a mini — A tiny child picking up a mini coconut on the beach');

    await saveMnemonic('learner-7', {
      conceptId: 'food.wota',
      keyword: 'water',
      imagery: '',
    }, 200);

    const list = await readMnemonics('learner-7');
    expect(list.map((entry) => entry.conceptId)).toEqual(['food.wota', 'people.pikinini']);
    expect(indexMnemonicsByConcept(list).get('food.wota')?.keyword).toBe('water');

    expect(await saveMnemonic('learner-7', { conceptId: 'food.wota', keyword: '  ', imagery: '' })).toBeNull();
    expect((await readMnemonics('learner-7')).map((entry) => entry.conceptId)).toEqual(['people.pikinini']);

    await deleteMnemonic('learner-7', 'people.pikinini');
    expect(await readMnemonics('learner-7')).toEqual([]);

    await saveWord(null, { conceptId: 'greet.halo', bi: 'halo', vi: 'xin chào', glossEn: 'hello' }, 500);
    const saved = await readSavedWords(undefined);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ userId: GUEST_USER_ID, conceptId: 'greet.halo', bi: 'halo', vi: 'xin chào' });
    await deleteSavedWord(null, 'greet.halo');
    expect(await readSavedWords(null)).toEqual([]);
  });
});
