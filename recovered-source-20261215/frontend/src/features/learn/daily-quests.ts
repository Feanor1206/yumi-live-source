export type DailyQuestKind = 'recall' | 'audio' | 'speaking';

export type DailyQuestId = 'xp' | 'recall' | 'audio';

export type DailyQuestsDayState = {
  day: string;
  recall: number;
  audio: number;
  speaking: number;
  updatedAt: number;
  celebrated?: boolean;
};

export type EvaluatedDailyQuest = {
  id: DailyQuestId;
  strand: 'core' | 'recall' | 'audio';
  current: number;
  target: number;
  ratio: number;
  completed: boolean;
  href: string;
};

export type DailyQuestsSummary = {
  quests: readonly [EvaluatedDailyQuest, EvaluatedDailyQuest, EvaluatedDailyQuest];
  completedCount: number;
  totalCount: 3;
  allCompleted: boolean;
};

export const DAILY_QUESTS_STORAGE_KEY = 'yumi:daily-quests:v1';
export const DAILY_QUESTS_EVENT = 'yumi:daily-quests-updated';

const LOCAL_SCOPE = 'local';
const MAX_STORED_DAYS = 14;
const AUDIO_CLIPS_TARGET = 3;
const RECALL_ROUNDS_TARGET = 1;

export function getLocalDayKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function normalizeDay(day?: string): string {
  const trimmed = day?.trim();
  if (trimmed && /^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  return getLocalDayKey();
}

function normalizeScope(userId?: string | null): string {
  const trimmed = userId?.trim();
  return trimmed ? trimmed : LOCAL_SCOPE;
}

function storageEntryKey(scope: string, day: string): string {
  return `${scope}:${day}`;
}

function emptyDayState(day: string): DailyQuestsDayState {
  return { day, recall: 0, audio: 0, speaking: 0, updatedAt: 0 };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function parseDayState(raw: unknown, fallbackDay: string): DailyQuestsDayState | null {
  if (!isRecord(raw)) return null;
  const day = typeof raw.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.day)
    ? raw.day
    : fallbackDay;
  const recall = isFiniteNonNegative(raw.recall) ? Math.floor(raw.recall) : 0;
  const audio = isFiniteNonNegative(raw.audio) ? Math.floor(raw.audio) : 0;
  const speaking = isFiniteNonNegative(raw.speaking) ? Math.floor(raw.speaking) : 0;
  const updatedAt = isFiniteNonNegative(raw.updatedAt) ? Math.floor(raw.updatedAt) : 0;
  const celebrated = raw.celebrated === true ? true : undefined;
  return celebrated ? { day, recall, audio, speaking, updatedAt, celebrated } : { day, recall, audio, speaking, updatedAt };
}

function readStorageMap(): Record<string, DailyQuestsDayState> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(DAILY_QUESTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return {};
    const result: Record<string, DailyQuestsDayState> = {};
    for (const [key, value] of Object.entries(parsed)) {
      const separator = key.lastIndexOf(':');
      const fallbackDay = separator > 0 ? key.slice(separator + 1) : getLocalDayKey();
      const state = parseDayState(value, fallbackDay);
      if (state) result[key] = state;
    }
    return result;
  } catch {
    return {};
  }
}

function pruneOldEntries(map: Record<string, DailyQuestsDayState>): Record<string, DailyQuestsDayState> {
  const entries = Object.entries(map);
  const uniqueDays = [...new Set(entries.map(([, value]) => value.day))].sort();
  if (uniqueDays.length <= MAX_STORED_DAYS) return map;
  const keepDays = new Set(uniqueDays.slice(-MAX_STORED_DAYS));
  const pruned: Record<string, DailyQuestsDayState> = {};
  for (const [key, value] of entries) {
    if (keepDays.has(value.day)) pruned[key] = value;
  }
  return pruned;
}

function writeStorageMap(map: Record<string, DailyQuestsDayState>): void {
  if (typeof window === 'undefined') return;
  try {
    const pruned = pruneOldEntries(map);
    window.localStorage.setItem(DAILY_QUESTS_STORAGE_KEY, JSON.stringify(pruned));
  } catch {
    // The page still works when the browser blocks storage.
  }
}

function dispatchQuestsUpdate(detail: {
  kind?: DailyQuestKind;
  scope: string;
  day: string;
  state: DailyQuestsDayState;
}): void {
  if (typeof window === 'undefined' || typeof CustomEvent === 'undefined') return;
  window.dispatchEvent(new CustomEvent(DAILY_QUESTS_EVENT, { detail }));
}

export function readAllDailyQuests(): Record<string, DailyQuestsDayState> {
  return readStorageMap();
}

export function readDailyQuestsState(
  userId?: string | null,
  day?: string,
): DailyQuestsDayState {
  const targetDay = normalizeDay(day);
  const scope = normalizeScope(userId);
  const map = readStorageMap();

  if (scope === LOCAL_SCOPE) {
    return map[storageEntryKey(LOCAL_SCOPE, targetDay)] ?? emptyDayState(targetDay);
  }

  const userState = map[storageEntryKey(scope, targetDay)];
  const localState = map[storageEntryKey(LOCAL_SCOPE, targetDay)];
  if (!userState && !localState) return emptyDayState(targetDay);
  if (!userState) return { ...localState, day: targetDay };
  if (!localState) return { ...userState, day: targetDay };

  return {
    day: targetDay,
    recall: userState.recall + localState.recall,
    audio: userState.audio + localState.audio,
    speaking: userState.speaking + localState.speaking,
    updatedAt: Math.max(userState.updatedAt, localState.updatedAt),
    ...(userState.celebrated || localState.celebrated ? { celebrated: true } : {}),
  };
}

export function recordDailyQuestProgress(
  kind: DailyQuestKind,
  userId?: string | null,
  options?: { day?: string; amount?: number },
): DailyQuestsDayState {
  const targetDay = normalizeDay(options?.day);
  const scope = normalizeScope(userId);
  const increment = isFiniteNonNegative(options?.amount) && options.amount > 0
    ? Math.floor(options.amount)
    : 1;

  const map = readStorageMap();
  const key = storageEntryKey(scope, targetDay);
  const existing = map[key] ?? emptyDayState(targetDay);
  const updated: DailyQuestsDayState = {
    ...existing,
    day: targetDay,
    [kind]: existing[kind] + increment,
    updatedAt: Date.now(),
  };

  map[key] = updated;
  writeStorageMap(map);
  dispatchQuestsUpdate({ kind, scope, day: targetDay, state: updated });
  return readDailyQuestsState(userId, targetDay);
}

export function markDailyQuestsCelebrated(userId?: string | null, day?: string): void {
  const targetDay = normalizeDay(day);
  const scope = normalizeScope(userId);
  const map = readStorageMap();
  const key = storageEntryKey(scope, targetDay);
  const existing = map[key] ?? emptyDayState(targetDay);
  if (existing.celebrated) return;
  const updated: DailyQuestsDayState = {
    ...existing,
    day: targetDay,
    celebrated: true,
    updatedAt: Date.now(),
  };
  map[key] = updated;
  writeStorageMap(map);
}

export function subscribeDailyQuests(handler: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onCustom = () => handler();
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === DAILY_QUESTS_STORAGE_KEY) handler();
  };
  window.addEventListener(DAILY_QUESTS_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(DAILY_QUESTS_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

export function evaluateDailyQuests({
  xpToday,
  dailyGoalXp,
  state,
}: {
  xpToday: number;
  dailyGoalXp: number;
  state: DailyQuestsDayState;
}): DailyQuestsSummary {
  const safeGoal = Math.max(1, Math.round(Number.isFinite(dailyGoalXp) ? dailyGoalXp : 20));
  const safeXp = Math.max(0, Math.round(Number.isFinite(xpToday) ? xpToday : 0));
  const xpDone = safeXp >= safeGoal;

  const xpQuest: EvaluatedDailyQuest = {
    id: 'xp',
    strand: 'core',
    current: Math.min(safeXp, safeGoal),
    target: safeGoal,
    ratio: xpDone ? 1 : Math.min(1, safeXp / safeGoal),
    completed: xpDone,
    href: '#course-lessons',
  };

  const recallDone = state.recall >= RECALL_ROUNDS_TARGET;
  const recallQuest: EvaluatedDailyQuest = {
    id: 'recall',
    strand: 'recall',
    current: Math.min(Math.max(0, state.recall), RECALL_ROUNDS_TARGET),
    target: RECALL_ROUNDS_TARGET,
    ratio: recallDone ? 1 : 0,
    completed: recallDone,
    href: '/play/recall',
  };

  const voiceDone = state.speaking >= 1 || state.audio >= AUDIO_CLIPS_TARGET;
  const voiceCurrent = state.speaking >= 1
    ? AUDIO_CLIPS_TARGET
    : Math.min(Math.max(0, state.audio), AUDIO_CLIPS_TARGET);
  const audioQuest: EvaluatedDailyQuest = {
    id: 'audio',
    strand: 'audio',
    current: voiceCurrent,
    target: AUDIO_CLIPS_TARGET,
    ratio: voiceDone ? 1 : Math.min(1, voiceCurrent / AUDIO_CLIPS_TARGET),
    completed: voiceDone,
    href: '/play/dictation',
  };

  const quests: readonly [EvaluatedDailyQuest, EvaluatedDailyQuest, EvaluatedDailyQuest] = [
    xpQuest,
    recallQuest,
    audioQuest,
  ];
  const completedCount = quests.filter((quest) => quest.completed).length;

  return {
    quests,
    completedCount,
    totalCount: 3,
    allCompleted: completedCount === 3,
  };
}
