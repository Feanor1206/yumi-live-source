export const NOTEBOOK_DB_NAME = 'yumi-notebook';
export const NOTEBOOK_DB_VERSION = 2;

export const MISTAKES_STORE = 'mistakes';
export const MISTAKES_COURSE_INDEX = 'by-course';

export const MNEMONICS_STORE = 'mnemonics';
export const MNEMONICS_USER_INDEX = 'by-user';

export const SAVED_WORDS_STORE = 'saved_words';
export const SAVED_WORDS_USER_INDEX = 'by-user';

export const GUEST_USER_ID = 'guest';

type NotebookStoreName =
  | typeof MISTAKES_STORE
  | typeof MNEMONICS_STORE
  | typeof SAVED_WORDS_STORE;

export function resolveNotebookUserId(userId?: string | null): string {
  const trimmed = userId?.trim();
  return trimmed ? trimmed : GUEST_USER_ID;
}

function upgradeNotebookDb(db: IDBDatabase, transaction: IDBTransaction | null): void {
  if (!db.objectStoreNames.contains(MISTAKES_STORE)) {
    const mistakes = db.createObjectStore(MISTAKES_STORE, {
      keyPath: ['userId', 'courseId', 'sessionId', 'exerciseId'],
    });
    mistakes.createIndex(MISTAKES_COURSE_INDEX, ['userId', 'courseId']);
  } else if (transaction) {
    const mistakes = transaction.objectStore(MISTAKES_STORE);
    if (!mistakes.indexNames.contains(MISTAKES_COURSE_INDEX)) {
      mistakes.createIndex(MISTAKES_COURSE_INDEX, ['userId', 'courseId']);
    }
  }

  if (!db.objectStoreNames.contains(MNEMONICS_STORE)) {
    const mnemonics = db.createObjectStore(MNEMONICS_STORE, {
      keyPath: ['userId', 'conceptId'],
    });
    mnemonics.createIndex(MNEMONICS_USER_INDEX, 'userId');
  } else if (transaction) {
    const mnemonics = transaction.objectStore(MNEMONICS_STORE);
    if (!mnemonics.indexNames.contains(MNEMONICS_USER_INDEX)) {
      mnemonics.createIndex(MNEMONICS_USER_INDEX, 'userId');
    }
  }

  if (!db.objectStoreNames.contains(SAVED_WORDS_STORE)) {
    const savedWords = db.createObjectStore(SAVED_WORDS_STORE, {
      keyPath: ['userId', 'conceptId'],
    });
    savedWords.createIndex(SAVED_WORDS_USER_INDEX, 'userId');
  } else if (transaction) {
    const savedWords = transaction.objectStore(SAVED_WORDS_STORE);
    if (!savedWords.indexNames.contains(SAVED_WORDS_USER_INDEX)) {
      savedWords.createIndex(SAVED_WORDS_USER_INDEX, 'userId');
    }
  }
}

export function openNotebookDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is unavailable in this environment'));
  }

  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(NOTEBOOK_DB_NAME, NOTEBOOK_DB_VERSION);
    request.onupgradeneeded = () => {
      upgradeNotebookDb(request.result, request.transaction);
    };
    request.onerror = () => reject(request.error ?? new Error('Failed to open notebook database'));
    request.onsuccess = () => resolve(request.result);
  });
}

export async function withNotebookStore<T>(
  storeName: NotebookStoreName,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore, transaction: IDBTransaction) => Promise<T>,
): Promise<T> {
  const db = await openNotebookDb();
  try {
    const transaction = db.transaction(storeName, mode);
    const store = transaction.objectStore(storeName);
    return await run(store, transaction);
  } finally {
    db.close();
  }
}

export function awaitTransaction(transaction: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB transaction failed'));
  });
}

export function awaitRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
    request.onsuccess = () => resolve(request.result);
  });
}
