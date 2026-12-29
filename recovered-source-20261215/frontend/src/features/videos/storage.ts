import {
  CURATED_BISLAMA_VIDEOS,
  type BislamaVideo,
  type DurationBucket,
  type VideoLevel,
  type VideoTopic,
} from './catalog';
import { inferDurationBucket, parseYouTubeVideoId } from './youtube';

export const VIDEO_LIBRARY_STORAGE_KEY = 'yumi:video-library:v1';
export const VIDEO_LIBRARY_EVENT = 'yumi:video-library-updated';

const MAX_TITLE_LENGTH = 140;
const MAX_CHANNEL_LENGTH = 80;
const MAX_SUMMARY_LENGTH = 300;
const MAX_NOTE_LENGTH = 2000;
const MAX_CUSTOM_VIDEOS = 100;

export type VideoLibrarySnapshot = {
  customVideos: readonly BislamaVideo[];
  savedIds: readonly string[];
  watchedIds: readonly string[];
  notes: Readonly<Record<string, string>>;
};

export type CustomVideoInput = {
  urlOrId: string;
  title: string;
  channel?: string;
  topic?: VideoTopic;
  level?: VideoLevel;
  durationSec?: number | null;
  durationBucket?: DurationBucket;
  summaryVi?: string;
  summaryEn?: string;
  relatedTerms?: readonly string[];
};

export const EMPTY_VIDEO_LIBRARY_SNAPSHOT: VideoLibrarySnapshot = Object.freeze({
  customVideos: Object.freeze([]),
  savedIds: Object.freeze([]),
  watchedIds: Object.freeze([]),
  notes: Object.freeze({}),
});

const CURATED_VIDEO_IDS = new Set(CURATED_BISLAMA_VIDEOS.map((video) => video.id));

let cachedRaw: string | null | undefined;
let cachedSnapshot: VideoLibrarySnapshot = EMPTY_VIDEO_LIBRARY_SNAPSHOT;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isVideoTopic(value: unknown): value is VideoTopic {
  return value === 'greetings' || value === 'lessons' || value === 'native' || value === 'culture';
}

function isVideoLevel(value: unknown): value is VideoLevel {
  return value === 'a1' || value === 'a2' || value === 'b1';
}

function isDurationBucket(value: unknown): value is DurationBucket {
  return value === 'short' || value === 'medium' || value === 'long';
}

function isHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function parseStoredVideo(raw: unknown): BislamaVideo | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string') return null;
  const validId = parseYouTubeVideoId(raw.id);
  if (!validId || validId !== raw.id) return null;

  if (typeof raw.title !== 'string') return null;
  const title = raw.title.trim().slice(0, MAX_TITLE_LENGTH);
  if (!title) return null;

  const channel = typeof raw.channel === 'string' && raw.channel.trim()
    ? raw.channel.trim().slice(0, MAX_CHANNEL_LENGTH)
    : 'YouTube';
  const topic: VideoTopic = isVideoTopic(raw.topic) ? raw.topic : 'lessons';
  const level: VideoLevel = isVideoLevel(raw.level) ? raw.level : 'a1';
  const durationSec = typeof raw.durationSec === 'number' && Number.isFinite(raw.durationSec) && raw.durationSec >= 0
    ? Math.floor(raw.durationSec)
    : null;
  const durationBucket: DurationBucket = isDurationBucket(raw.durationBucket)
    ? raw.durationBucket
    : inferDurationBucket(durationSec);
  const summaryVi = typeof raw.summaryVi === 'string' ? raw.summaryVi.trim().slice(0, MAX_SUMMARY_LENGTH) : '';
  const summaryEn = typeof raw.summaryEn === 'string' ? raw.summaryEn.trim().slice(0, MAX_SUMMARY_LENGTH) : '';
  const relatedTerms = Array.isArray(raw.relatedTerms)
    ? raw.relatedTerms
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 12)
    : [];
  const addedAt = typeof raw.addedAt === 'number' && Number.isFinite(raw.addedAt) && raw.addedAt >= 0
    ? Math.floor(raw.addedAt)
    : undefined;

  return {
    id: validId,
    title,
    channel,
    ...(isHttpUrl(raw.channelUrl) ? { channelUrl: raw.channelUrl } : {}),
    topic,
    level,
    durationSec,
    durationBucket,
    summaryVi,
    summaryEn,
    relatedTerms,
    isCustom: true,
    ...(addedAt !== undefined ? { addedAt } : {}),
  };
}

function parseIdList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const validId = parseYouTubeVideoId(item);
    if (!validId || validId !== item || seen.has(validId)) continue;
    seen.add(validId);
    ids.push(validId);
  }
  return ids;
}

function parseNotes(raw: unknown): Record<string, string> {
  if (!isRecord(raw)) return {};
  const notes: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    const validId = parseYouTubeVideoId(key);
    if (!validId || validId !== key || typeof value !== 'string') continue;
    if (value.trim().length === 0) continue;
    notes[validId] = value.slice(0, MAX_NOTE_LENGTH);
  }
  return notes;
}

function parseLibraryPayload(raw: string): VideoLibrarySnapshot {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return EMPTY_VIDEO_LIBRARY_SNAPSHOT;
  }

  if (!isRecord(parsed)) return EMPTY_VIDEO_LIBRARY_SNAPSHOT;

  const customSeen = new Set<string>();
  const customVideos: BislamaVideo[] = [];
  if (Array.isArray(parsed.customVideos)) {
    for (const item of parsed.customVideos) {
      const video = parseStoredVideo(item);
      if (!video || customSeen.has(video.id)) continue;
      customSeen.add(video.id);
      customVideos.push(video);
      if (customVideos.length >= MAX_CUSTOM_VIDEOS) break;
    }
  }

  const savedIds = parseIdList(parsed.savedIds);
  const watchedIds = parseIdList(parsed.watchedIds);
  const notes = parseNotes(parsed.notes);

  return {
    customVideos,
    savedIds,
    watchedIds,
    notes,
  };
}

function dispatchLibraryUpdate(): void {
  if (typeof window === 'undefined' || typeof CustomEvent === 'undefined') return;
  window.dispatchEvent(new CustomEvent(VIDEO_LIBRARY_EVENT));
}

function writeLibrarySnapshot(next: VideoLibrarySnapshot): boolean {
  if (typeof window === 'undefined') return false;
  const serialized = JSON.stringify({
    customVideos: next.customVideos,
    savedIds: next.savedIds,
    watchedIds: next.watchedIds,
    notes: next.notes,
  });
  try {
    window.localStorage.setItem(VIDEO_LIBRARY_STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedSnapshot = next;
    dispatchLibraryUpdate();
    return true;
  } catch {
    // The page still works when the browser blocks storage.
    return false;
  }
}

export function readVideoLibrarySnapshot(): VideoLibrarySnapshot {
  if (typeof window === 'undefined') return EMPTY_VIDEO_LIBRARY_SNAPSHOT;
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(VIDEO_LIBRARY_STORAGE_KEY);
  } catch {
    return EMPTY_VIDEO_LIBRARY_SNAPSHOT;
  }

  if (raw === null) {
    cachedRaw = null;
    cachedSnapshot = EMPTY_VIDEO_LIBRARY_SNAPSHOT;
    return EMPTY_VIDEO_LIBRARY_SNAPSHOT;
  }

  if (raw === cachedRaw) {
    return cachedSnapshot;
  }

  const parsed = parseLibraryPayload(raw);
  cachedRaw = raw;
  cachedSnapshot = parsed;
  return parsed;
}

export function subscribeVideoLibrary(handler: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onCustom = () => handler();
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === VIDEO_LIBRARY_STORAGE_KEY) handler();
  };
  window.addEventListener(VIDEO_LIBRARY_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(VIDEO_LIBRARY_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

export function addCustomVideo(input: CustomVideoInput): BislamaVideo | null {
  const validId = parseYouTubeVideoId(input.urlOrId);
  if (!validId) return null;

  const title = input.title.trim().slice(0, MAX_TITLE_LENGTH);
  if (!title) return null;

  const channel = input.channel?.trim().slice(0, MAX_CHANNEL_LENGTH) || 'YouTube';
  const topic: VideoTopic = input.topic && isVideoTopic(input.topic) ? input.topic : 'lessons';
  const level: VideoLevel = input.level && isVideoLevel(input.level) ? input.level : 'a1';
  const durationSec = typeof input.durationSec === 'number' && Number.isFinite(input.durationSec) && input.durationSec >= 0
    ? Math.floor(input.durationSec)
    : null;
  const durationBucket: DurationBucket = input.durationBucket && isDurationBucket(input.durationBucket)
    ? input.durationBucket
    : inferDurationBucket(durationSec);
  const summaryVi = input.summaryVi?.trim().slice(0, MAX_SUMMARY_LENGTH) ?? '';
  const summaryEn = input.summaryEn?.trim().slice(0, MAX_SUMMARY_LENGTH) ?? '';
  const relatedTerms = (input.relatedTerms ?? [])
    .map((term) => term.trim())
    .filter(Boolean)
    .slice(0, 12);

  const video: BislamaVideo = {
    id: validId,
    title,
    channel,
    topic,
    level,
    durationSec,
    durationBucket,
    summaryVi,
    summaryEn,
    relatedTerms,
    isCustom: true,
    addedAt: Date.now(),
  };

  const current = readVideoLibrarySnapshot();
  const customVideos = [
    video,
    ...current.customVideos.filter((item) => item.id !== validId),
  ].slice(0, MAX_CUSTOM_VIDEOS);

  writeLibrarySnapshot({
    ...current,
    customVideos,
  });

  return video;
}

export function removeCustomVideo(id: string): boolean {
  const validId = parseYouTubeVideoId(id);
  if (!validId) return false;

  const current = readVideoLibrarySnapshot();
  const remaining = current.customVideos.filter((video) => video.id !== validId);
  if (remaining.length === current.customVideos.length) return false;

  const keepMetadata = CURATED_VIDEO_IDS.has(validId);
  const savedIds = keepMetadata
    ? current.savedIds
    : current.savedIds.filter((item) => item !== validId);
  const watchedIds = keepMetadata
    ? current.watchedIds
    : current.watchedIds.filter((item) => item !== validId);

  let notes: Readonly<Record<string, string>> = current.notes;
  if (!keepMetadata && Object.prototype.hasOwnProperty.call(current.notes, validId)) {
    const nextNotes: Record<string, string> = {};
    for (const [key, value] of Object.entries(current.notes)) {
      if (key !== validId) nextNotes[key] = value;
    }
    notes = nextNotes;
  }

  writeLibrarySnapshot({
    customVideos: remaining,
    savedIds,
    watchedIds,
    notes,
  });

  return true;
}

export function toggleSavedVideo(id: string): boolean {
  const validId = parseYouTubeVideoId(id);
  if (!validId) return false;

  const current = readVideoLibrarySnapshot();
  const exists = current.savedIds.includes(validId);
  const savedIds = exists
    ? current.savedIds.filter((item) => item !== validId)
    : [...current.savedIds, validId];

  writeLibrarySnapshot({
    ...current,
    savedIds,
  });

  return !exists;
}

export function toggleWatchedVideo(id: string, forceWatched?: boolean): boolean {
  const validId = parseYouTubeVideoId(id);
  if (!validId) return false;

  const current = readVideoLibrarySnapshot();
  const isWatched = current.watchedIds.includes(validId);
  const nextWatched = forceWatched !== undefined ? forceWatched : !isWatched;
  if (nextWatched === isWatched) return nextWatched;

  const watchedIds = nextWatched
    ? [...current.watchedIds, validId]
    : current.watchedIds.filter((item) => item !== validId);

  writeLibrarySnapshot({
    ...current,
    watchedIds,
  });

  return nextWatched;
}

export function saveVideoNote(id: string, note: string): string {
  const validId = parseYouTubeVideoId(id);
  if (!validId) return '';

  const current = readVideoLibrarySnapshot();
  const capped = note.slice(0, MAX_NOTE_LENGTH);
  const isEmpty = capped.trim().length === 0;
  const existing = current.notes[validId] ?? '';

  if (isEmpty && existing === '') return '';
  if (!isEmpty && existing === capped) return capped;

  const nextNotes: Record<string, string> = {};
  for (const [key, value] of Object.entries(current.notes)) {
    if (key !== validId) nextNotes[key] = value;
  }
  if (!isEmpty) {
    nextNotes[validId] = capped;
  }

  writeLibrarySnapshot({
    ...current,
    notes: nextNotes,
  });

  return isEmpty ? '' : capped;
}
