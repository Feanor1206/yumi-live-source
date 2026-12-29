import {
  awaitRequest,
  awaitTransaction,
  MNEMONICS_STORE,
  MNEMONICS_USER_INDEX,
  resolveNotebookUserId,
  SAVED_WORDS_STORE,
  SAVED_WORDS_USER_INDEX,
  withNotebookStore,
} from './notebook-db';

export const MAX_MNEMONIC_KEYWORD_LENGTH = 120;
export const MAX_MNEMONIC_IMAGERY_LENGTH = 200;

export type MnemonicEntry = {
  userId: string;
  conceptId: string;
  keyword: string;
  imagery: string;
  updatedAt: number;
};

export type MnemonicInput = {
  conceptId: string;
  keyword: string;
  imagery: string;
};

export type SavedWordEntry = {
  userId: string;
  conceptId: string;
  bi: string;
  vi: string;
  glossEn?: string;
  audioUrl?: string;
  savedAt: number;
};

export type SavedWordInput = {
  conceptId: string;
  bi: string;
  vi: string;
  glossEn?: string;
  audioUrl?: string;
};

export const mnemonicsKey = (userId: string) => ['mnemonics', resolveNotebookUserId(userId)] as const;
export const savedWordsKey = (userId: string) => ['saved-words', resolveNotebookUserId(userId)] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isMnemonicEntry(value: unknown): value is MnemonicEntry {
  if (!isRecord(value)) return false;
  return typeof value.userId === 'string'
    && typeof value.conceptId === 'string'
    && typeof value.keyword === 'string'
    && typeof value.imagery === 'string'
    && typeof value.updatedAt === 'number';
}

function isSavedWordEntry(value: unknown): value is SavedWordEntry {
  if (!isRecord(value)) return false;
  return typeof value.userId === 'string'
    && typeof value.conceptId === 'string'
    && typeof value.bi === 'string'
    && typeof value.vi === 'string'
    && (value.glossEn === undefined || typeof value.glossEn === 'string')
    && (value.audioUrl === undefined || typeof value.audioUrl === 'string')
    && typeof value.savedAt === 'number';
}

function clampField(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength).trim();
}

export function normalizeMnemonicInput(input: MnemonicInput): MnemonicInput | null {
  const conceptId = input.conceptId.trim();
  const keyword = clampField(input.keyword, MAX_MNEMONIC_KEYWORD_LENGTH);
  const imagery = clampField(input.imagery, MAX_MNEMONIC_IMAGERY_LENGTH);
  if (!conceptId || (!keyword && !imagery)) return null;
  return { conceptId, keyword, imagery };
}

export function formatMnemonicHint(entry: Pick<MnemonicEntry, 'keyword' | 'imagery'>): string {
  const keyword = entry.keyword.trim();
  const imagery = entry.imagery.trim();
  if (keyword && imagery) return `${keyword} — ${imagery}`;
  return keyword || imagery;
}

export function indexMnemonicsByConcept(entries: readonly MnemonicEntry[]): Map<string, MnemonicEntry> {
  const map = new Map<string, MnemonicEntry>();
  for (const entry of entries) {
    map.set(entry.conceptId, entry);
  }
  return map;
}

export async function readMnemonics(userId?: string | null): Promise<MnemonicEntry[]> {
  const owner = resolveNotebookUserId(userId);
  return withNotebookStore(MNEMONICS_STORE, 'readonly', async (store) => {
    const index = store.index(MNEMONICS_USER_INDEX);
    const raw: unknown = await awaitRequest(index.getAll(owner));
    const entries = Array.isArray(raw) ? raw.filter(isMnemonicEntry) : [];
    return entries.sort((a, b) => b.updatedAt - a.updatedAt);
  });
}

export async function saveMnemonic(
  userId: string | null | undefined,
  input: MnemonicInput,
  now: number = Date.now(),
): Promise<MnemonicEntry | null> {
  const owner = resolveNotebookUserId(userId);
  const normalized = normalizeMnemonicInput(input);
  if (!normalized) {
    const conceptId = input.conceptId.trim();
    if (conceptId) await deleteMnemonic(owner, conceptId);
    return null;
  }

  const record: MnemonicEntry = {
    userId: owner,
    conceptId: normalized.conceptId,
    keyword: normalized.keyword,
    imagery: normalized.imagery,
    updatedAt: now,
  };

  await withNotebookStore(MNEMONICS_STORE, 'readwrite', async (store, transaction) => {
    const done = awaitTransaction(transaction);
    store.put(record);
    await done;
  });

  return record;
}

export async function deleteMnemonic(userId: string | null | undefined, conceptId: string): Promise<void> {
  const owner = resolveNotebookUserId(userId);
  const trimmedConcept = conceptId.trim();
  if (!trimmedConcept) return;

  await withNotebookStore(MNEMONICS_STORE, 'readwrite', async (store, transaction) => {
    const done = awaitTransaction(transaction);
    store.delete([owner, trimmedConcept]);
    await done;
  });
}

export async function readSavedWords(userId?: string | null): Promise<SavedWordEntry[]> {
  const owner = resolveNotebookUserId(userId);
  return withNotebookStore(SAVED_WORDS_STORE, 'readonly', async (store) => {
    const index = store.index(SAVED_WORDS_USER_INDEX);
    const raw: unknown = await awaitRequest(index.getAll(owner));
    const entries = Array.isArray(raw) ? raw.filter(isSavedWordEntry) : [];
    return entries.sort((a, b) => b.savedAt - a.savedAt);
  });
}

export async function saveWord(
  userId: string | null | undefined,
  input: SavedWordInput,
  now: number = Date.now(),
): Promise<SavedWordEntry> {
  const owner = resolveNotebookUserId(userId);
  const record: SavedWordEntry = {
    userId: owner,
    conceptId: input.conceptId.trim(),
    bi: input.bi.trim(),
    vi: input.vi.trim(),
    ...(input.glossEn?.trim() ? { glossEn: input.glossEn.trim() } : {}),
    ...(input.audioUrl?.trim() ? { audioUrl: input.audioUrl.trim() } : {}),
    savedAt: now,
  };

  await withNotebookStore(SAVED_WORDS_STORE, 'readwrite', async (store, transaction) => {
    const done = awaitTransaction(transaction);
    store.put(record);
    await done;
  });

  return record;
}

export async function deleteSavedWord(userId: string | null | undefined, conceptId: string): Promise<void> {
  const owner = resolveNotebookUserId(userId);
  const trimmedConcept = conceptId.trim();
  if (!trimmedConcept) return;

  await withNotebookStore(SAVED_WORDS_STORE, 'readwrite', async (store, transaction) => {
    const done = awaitTransaction(transaction);
    store.delete([owner, trimmedConcept]);
    await done;
  });
}
