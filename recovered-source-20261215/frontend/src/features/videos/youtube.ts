import { foldText } from '@/features/assistant/text';
import {
  CURATED_BISLAMA_VIDEOS,
  type BislamaVideo,
  type DurationBucket,
  type VideoLevel,
  type VideoTopic,
} from './catalog';

export type VideoTopicFilter = 'all' | VideoTopic | 'saved';
export type VideoLevelFilter = 'all' | VideoLevel;
export type VideoDurationFilter = 'all' | DurationBucket;

export type VideoFilterState = {
  topic: VideoTopicFilter;
  level: VideoLevelFilter;
  duration: VideoDurationFilter;
  query: string;
  savedIds: ReadonlySet<string>;
};

export type YouTubeEmbedOptions = {
  autoplay?: boolean;
  uiLang?: 'vi' | 'en';
};

const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const SHORT_PATH_PATTERN = /^\/([A-Za-z0-9_-]{11})\/?$/;
const SHORTS_PATH_PATTERN = /^\/shorts\/([A-Za-z0-9_-]{11})\/?$/;
const EMBED_PATH_PATTERN = /^\/embed\/([A-Za-z0-9_-]{11})\/?$/;

const WATCH_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
]);

const STANDARD_YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
]);

const NOCOOKIE_HOSTS = new Set([
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const YOUTU_BE_HOSTS = new Set(['youtu.be', 'www.youtu.be']);

function hasUnsafeRawPath(rawUrl: string): boolean {
  if (rawUrl.includes('\\')) return true;
  const schemeEnd = rawUrl.indexOf('://');
  if (schemeEnd === -1) return true;
  const afterScheme = rawUrl.slice(schemeEnd + 3);
  const pathStart = afterScheme.search(/[/?#]/);
  if (pathStart === -1 || afterScheme[pathStart] !== '/') return false;
  const rest = afterScheme.slice(pathStart);
  const pathEnd = rest.search(/[?#]/);
  const rawPath = pathEnd === -1 ? rest : rest.slice(0, pathEnd);
  if (rawPath.includes('..') || rawPath.includes('//')) return true;
  const lower = rawPath.toLowerCase();
  return lower.includes('%2e') || lower.includes('%2f') || lower.includes('%5c');
}

function assertValidYouTubeId(id: string): string {
  const validId = parseYouTubeVideoId(id);
  if (!validId) {
    throw new Error('Invalid YouTube video ID');
  }
  return validId;
}

function hasControlOrWhitespace(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) return true;
  }
  return /\s/.test(text);
}

export function parseYouTubeVideoId(input: string): string | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed || hasControlOrWhitespace(trimmed)) return null;

  if (YOUTUBE_ID_PATTERN.test(trimmed)) {
    return trimmed;
  }

  if (!/^https?:\/\//i.test(trimmed)) {
    return null;
  }

  if (hasUnsafeRawPath(trimmed)) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  if (parsed.username !== '' || parsed.password !== '' || parsed.port !== '') return null;

  const host = parsed.hostname.toLowerCase();

  if (YOUTU_BE_HOSTS.has(host)) {
    const match = SHORT_PATH_PATTERN.exec(parsed.pathname);
    return match ? match[1] : null;
  }

  if (NOCOOKIE_HOSTS.has(host)) {
    const match = EMBED_PATH_PATTERN.exec(parsed.pathname);
    return match ? match[1] : null;
  }

  if (WATCH_HOSTS.has(host) && parsed.pathname === '/watch') {
    const values = parsed.searchParams.getAll('v');
    if (values.length !== 1) return null;
    const candidate = values[0];
    return YOUTUBE_ID_PATTERN.test(candidate) ? candidate : null;
  }

  if (STANDARD_YOUTUBE_HOSTS.has(host)) {
    const shortsMatch = SHORTS_PATH_PATTERN.exec(parsed.pathname);
    if (shortsMatch) return shortsMatch[1];

    const embedMatch = EMBED_PATH_PATTERN.exec(parsed.pathname);
    if (embedMatch) return embedMatch[1];
  }

  return null;
}

export function buildYouTubeEmbedUrl(id: string, options?: YouTubeEmbedOptions): string {
  const validId = assertValidYouTubeId(id);
  const uiLang = options?.uiLang === 'en' ? 'en' : 'vi';
  const autoplay = options?.autoplay === true ? '&autoplay=1' : '';
  return `https://www.youtube-nocookie.com/embed/${validId}?rel=0&modestbranding=1&cc_load_policy=1&hl=${uiLang}${autoplay}`;
}

export function buildYouTubeWatchUrl(id: string): string {
  const validId = assertValidYouTubeId(id);
  return `https://www.youtube.com/watch?v=${validId}`;
}

export function buildYouTubeThumbnailUrl(id: string): string {
  const validId = assertValidYouTubeId(id);
  return `https://i.ytimg.com/vi/${validId}/hqdefault.jpg`;
}

export function formatVideoDuration(durationSec: number | null): string | null {
  if (durationSec === null || !Number.isFinite(durationSec) || durationSec < 0) return null;
  const total = Math.floor(durationSec);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const paddedSeconds = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${paddedSeconds}`;
  }
  return `${minutes}:${paddedSeconds}`;
}

export function inferDurationBucket(durationSec: number | null): DurationBucket {
  if (durationSec === null || !Number.isFinite(durationSec) || durationSec < 0) {
    return 'medium';
  }
  if (durationSec < 240) return 'short';
  if (durationSec <= 900) return 'medium';
  return 'long';
}

export function mergeVideoCatalog(
  customVideos: readonly BislamaVideo[],
  curatedVideos: readonly BislamaVideo[] = CURATED_BISLAMA_VIDEOS,
): BislamaVideo[] {
  const seen = new Set<string>();
  const merged: BislamaVideo[] = [];
  for (const video of customVideos) {
    if (seen.has(video.id)) continue;
    seen.add(video.id);
    merged.push(video);
  }
  for (const video of curatedVideos) {
    if (seen.has(video.id)) continue;
    seen.add(video.id);
    merged.push(video);
  }
  return merged;
}

function matchesSearchQuery(video: BislamaVideo, tokens: readonly string[]): boolean {
  if (tokens.length === 0) return true;
  const haystack = foldText([
    video.title,
    video.channel,
    video.summaryVi,
    video.summaryEn,
    ...video.relatedTerms,
  ].join(' '));
  return tokens.every((token) => haystack.includes(token));
}

export function filterBislamaVideos(
  videos: readonly BislamaVideo[],
  filters: VideoFilterState,
): BislamaVideo[] {
  const foldedQuery = foldText(filters.query);
  const queryTokens = foldedQuery ? foldedQuery.split(' ').filter(Boolean) : [];

  return videos.filter((video) => {
    if (filters.topic === 'saved') {
      if (!filters.savedIds.has(video.id) && video.isCustom !== true) return false;
    } else if (filters.topic !== 'all' && video.topic !== filters.topic) {
      return false;
    }

    if (filters.level !== 'all' && video.level !== filters.level) {
      return false;
    }

    if (filters.duration !== 'all' && video.durationBucket !== filters.duration) {
      return false;
    }

    return matchesSearchQuery(video, queryTokens);
  });
}

export function countVideosByTopic(
  videos: readonly BislamaVideo[],
  savedIds: ReadonlySet<string>,
): Record<VideoTopicFilter, number> {
  const counts: Record<VideoTopicFilter, number> = {
    all: videos.length,
    greetings: 0,
    lessons: 0,
    native: 0,
    culture: 0,
    saved: 0,
  };

  for (const video of videos) {
    counts[video.topic] += 1;
    if (savedIds.has(video.id) || video.isCustom === true) {
      counts.saved += 1;
    }
  }

  return counts;
}
