// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { askYumi } from '@/features/assistant/actions';
import { findGuides } from '@/features/assistant/retrieval';
import { CURATED_BISLAMA_VIDEOS } from './catalog';
import {
  addCustomVideo,
  EMPTY_VIDEO_LIBRARY_SNAPSHOT,
  readVideoLibrarySnapshot,
  removeCustomVideo,
  saveVideoNote,
  subscribeVideoLibrary,
  toggleSavedVideo,
  toggleWatchedVideo,
  VIDEO_LIBRARY_EVENT,
  VIDEO_LIBRARY_STORAGE_KEY,
} from './storage';
import {
  buildYouTubeEmbedUrl,
  buildYouTubeThumbnailUrl,
  buildYouTubeWatchUrl,
  countVideosByTopic,
  filterBislamaVideos,
  formatVideoDuration,
  mergeVideoCatalog,
  parseYouTubeVideoId,
} from './youtube';

describe('CURATED_BISLAMA_VIDEOS catalog', () => {
  it('checks the IDs and topics of all 14 videos', () => {
    expect(CURATED_BISLAMA_VIDEOS).toHaveLength(14);

    const ids = new Set(CURATED_BISLAMA_VIDEOS.map((video) => video.id));
    expect(ids.size).toBe(14);

    for (const video of CURATED_BISLAMA_VIDEOS) {
      expect(parseYouTubeVideoId(video.id)).toBe(video.id);
      expect(video.title.trim().length).toBeGreaterThan(0);
      expect(video.channel.trim().length).toBeGreaterThan(0);
      expect(video.summaryVi.trim().length).toBeGreaterThan(0);
      expect(video.summaryEn.trim().length).toBeGreaterThan(0);
      expect(video.relatedTerms.length).toBeGreaterThan(0);
      expect(video.durationSec).not.toBeNull();
      expect(video.durationSec ?? 0).toBeGreaterThan(0);
    }

    expect(ids.has('kYv9l5-fE7E')).toBe(false);
    expect(ids.has('FUBmXQr5bfE')).toBe(false);
    expect(ids.has('AjHoFL8pECQ')).toBe(false);

    const counts = countVideosByTopic(CURATED_BISLAMA_VIDEOS, new Set());
    expect(counts).toEqual({
      all: 14,
      greetings: 3,
      lessons: 4,
      native: 3,
      culture: 4,
      saved: 0,
    });
  });
});

describe('YouTube URL parser and builders', () => {
  it.each([
    ['rmvsIviezrg', 'rmvsIviezrg'],
    ['  -NrSATT7Y7M  ', '-NrSATT7Y7M'],
    ['https://www.youtube.com/watch?v=rmvsIviezrg', 'rmvsIviezrg'],
    ['http://youtube.com/watch?v=72jogr7RSGs&t=12s', '72jogr7RSGs'],
    ['https://m.youtube.com/watch?v=FRIYyfa0H2A&feature=share', 'FRIYyfa0H2A'],
    ['https://music.youtube.com/watch?v=4toq0GT0jGI&list=PLabc', '4toq0GT0jGI'],
    ['https://youtu.be/BOOuNoOcnYg?si=xyz123', 'BOOuNoOcnYg'],
    ['https://youtu.be/MynIQMdN3H4/', 'MynIQMdN3H4'],
    ['https://www.youtube.com/shorts/72jogr7RSGs', '72jogr7RSGs'],
    ['https://youtube.com/shorts/72jogr7RSGs?feature=share', '72jogr7RSGs'],
    ['https://youtube.com/embed/FuA0eVCTZmY?rel=0', 'FuA0eVCTZmY'],
    ['https://www.youtube.com/embed/RHJOlCbQbbU', 'RHJOlCbQbbU'],
    ['https://youtube-nocookie.com/embed/JrXDuR0WeCM', 'JrXDuR0WeCM'],
    ['https://www.youtube-nocookie.com/embed/-NrSATT7Y7M?hl=vi', '-NrSATT7Y7M'],
  ])('parses valid YouTube input %s -> %s', (input, expected) => {
    expect(parseYouTubeVideoId(input)).toBe(expected);
  });

  it.each([
    '',
    '   ',
    'short',
    'waytoolongvideoid123',
    'bad$chars!!',
    'javascript:alert(1)',
    'javascript://youtube.com/%0aalert(1)',
    'data:text/html,<script>alert(1)</script>',
    'https://evil-youtube.com/watch?v=rmvsIviezrg',
    'https://youtube.com.evil.com/watch?v=rmvsIviezrg',
    'https://vimeo.com/12345678901',
    'https://user@www.youtube.com/watch?v=rmvsIviezrg',
    'https://www.youtube.com:8080/watch?v=rmvsIviezrg',
    'https://youtu.be/rmvsIviezrg/extra',
    'https://www.youtube.com/shorts/rmvsIviezrg/extra',
    'https://www.youtube.com/embed/rmvsIviezrg/extra',
    'https://www.youtube.com/embed/foo/../rmvsIviezrg',
    'https://www.youtube.com/embed/%2e%2e/rmvsIviezrg',
    'https://www.youtube.com//embed/rmvsIviezrg',
    'https://www.youtube.com/embed/rmvsIviezrg\\..\\evil',
    'https://www.youtube.com/watch?v=rmvsIviezrg&v=72jogr7RSGs',
    'https://www.youtube.com/watch?v=too_short',
    'https://www.youtube.com/@Wikitongues',
    'https://www.youtube-nocookie.com/watch?v=rmvsIviezrg',
    'rmvsIviezrg\nalert(1)',
  ])('strictly rejects invalid or unsafe input: %s', (input) => {
    expect(parseYouTubeVideoId(input)).toBeNull();
  });

  it('builds privacy-enhanced youtube-nocookie embed, watch, and thumbnail URLs', () => {
    expect(buildYouTubeEmbedUrl('rmvsIviezrg')).toBe(
      'https://www.youtube-nocookie.com/embed/rmvsIviezrg?rel=0&modestbranding=1&cc_load_policy=1&hl=vi',
    );
    expect(buildYouTubeEmbedUrl('https://youtu.be/-NrSATT7Y7M', { autoplay: true, uiLang: 'en' })).toBe(
      'https://www.youtube-nocookie.com/embed/-NrSATT7Y7M?rel=0&modestbranding=1&cc_load_policy=1&hl=en&autoplay=1',
    );
    expect(buildYouTubeWatchUrl('rmvsIviezrg')).toBe('https://www.youtube.com/watch?v=rmvsIviezrg');
    expect(buildYouTubeThumbnailUrl('rmvsIviezrg')).toBe('https://i.ytimg.com/vi/rmvsIviezrg/hqdefault.jpg');

    expect(() => buildYouTubeEmbedUrl('javascript:alert(1)')).toThrow();
    expect(() => buildYouTubeWatchUrl('not-valid')).toThrow();
    expect(() => buildYouTubeThumbnailUrl('https://evil.test/watch?v=rmvsIviezrg')).toThrow();
  });

  it('formats short and long durations and handles missing values', () => {
    expect(formatVideoDuration(null)).toBeNull();
    expect(formatVideoDuration(-5)).toBeNull();
    expect(formatVideoDuration(Number.NaN)).toBeNull();
    expect(formatVideoDuration(0)).toBe('0:00');
    expect(formatVideoDuration(30)).toBe('0:30');
    expect(formatVideoDuration(71)).toBe('1:11');
    expect(formatVideoDuration(1789)).toBe('29:49');
    expect(formatVideoDuration(5822)).toBe('1:37:02');
  });
});

describe('multi-facet video filter engine', () => {
  it('filters by topic, level, duration, saved/custom status, and diacritic-insensitive search', () => {
    const customVideo = {
      id: 'R2P7pqWHvyQ',
      title: 'BISLAMA: 001 What is Bislama?',
      channel: 'Josh Snape',
      topic: 'lessons' as const,
      level: 'a1' as const,
      durationSec: 212,
      durationBucket: 'short' as const,
      summaryVi: 'Giới thiệu tổng quan về tiếng Bislama.',
      summaryEn: 'Overview of Bislama.',
      relatedTerms: ['halo'],
      isCustom: true,
    };
    const combined = mergeVideoCatalog([customVideo], CURATED_BISLAMA_VIDEOS);
    expect(combined[0].id).toBe('R2P7pqWHvyQ');
    expect(combined).toHaveLength(15);

    const counting = filterBislamaVideos(combined, {
      topic: 'all',
      level: 'all',
      duration: 'all',
      query: 'dem so',
      savedIds: new Set(),
    });
    expect(counting.map((video) => video.id)).toEqual(['MynIQMdN3H4']);

    const wikitongues = filterBislamaVideos(combined, {
      topic: 'native',
      level: 'b1',
      duration: 'short',
      query: 'WIKITONGUES',
      savedIds: new Set(),
    });
    expect(wikitongues.map((video) => video.id)).toEqual(['-NrSATT7Y7M', 'RHJOlCbQbbU']);

    const solwotaCulture = filterBislamaVideos(combined, {
      topic: 'culture',
      level: 'a2',
      duration: 'long',
      query: 'pijin blong solwota',
      savedIds: new Set(),
    });
    expect(solwotaCulture.map((video) => video.id)).toEqual(['YKqJn02F6ao']);

    const savedIds = new Set(['rmvsIviezrg', 'R2P7pqWHvyQ']);
    const savedOnly = filterBislamaVideos(combined, {
      topic: 'saved',
      level: 'all',
      duration: 'all',
      query: '',
      savedIds,
    });
    expect(savedOnly.map((video) => video.id)).toEqual(['R2P7pqWHvyQ', 'rmvsIviezrg']);

    const counts = countVideosByTopic(combined, savedIds);
    expect(counts.all).toBe(15);
    expect(counts.lessons).toBe(5);
    expect(counts.saved).toBe(2);
  });
});

describe('video library localStorage store', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('returns cached snapshot references suitable for useSyncExternalStore', () => {
    const initialA = readVideoLibrarySnapshot();
    const initialB = readVideoLibrarySnapshot();
    expect(initialA).toBe(EMPTY_VIDEO_LIBRARY_SNAPSHOT);
    expect(initialA).toBe(initialB);

    toggleSavedVideo('rmvsIviezrg');
    const afterSaveA = readVideoLibrarySnapshot();
    const afterSaveB = readVideoLibrarySnapshot();
    expect(afterSaveA).toBe(afterSaveB);
    expect(afterSaveA.savedIds).toEqual(['rmvsIviezrg']);
  });

  it('adds/removes custom videos, toggles saved/watched, persists notes, and notifies subscribers', () => {
    const listener = vi.fn();
    const eventListener = vi.fn();
    const unsubscribe = subscribeVideoLibrary(listener);
    window.addEventListener(VIDEO_LIBRARY_EVENT, eventListener);

    try {
      expect(addCustomVideo({ urlOrId: 'javascript:alert(1)', title: 'Bad' })).toBeNull();
      expect(addCustomVideo({ urlOrId: 'R2P7pqWHvyQ', title: '   ' })).toBeNull();

      const added = addCustomVideo({
        urlOrId: 'https://youtu.be/R2P7pqWHvyQ?si=test',
        title: '  What is Bislama?  ',
        channel: 'Josh Snape',
        topic: 'culture',
        level: 'a1',
      });
      expect(added).toMatchObject({
        id: 'R2P7pqWHvyQ',
        title: 'What is Bislama?',
        channel: 'Josh Snape',
        topic: 'culture',
        level: 'a1',
        durationSec: null,
        durationBucket: 'medium',
        isCustom: true,
      });

      expect(toggleSavedVideo('rmvsIviezrg')).toBe(true);
      expect(toggleSavedVideo('rmvsIviezrg')).toBe(false);
      expect(toggleSavedVideo('R2P7pqWHvyQ')).toBe(true);

      expect(toggleWatchedVideo('rmvsIviezrg', true)).toBe(true);
      const callsAfterFirstWatch = listener.mock.calls.length;
      expect(toggleWatchedVideo('rmvsIviezrg', true)).toBe(true);
      expect(listener.mock.calls.length).toBe(callsAfterFirstWatch);
      expect(toggleWatchedVideo('rmvsIviezrg')).toBe(false);

      expect(saveVideoNote('rmvsIviezrg', 'halo = xin chào ')).toBe('halo = xin chào ');
      expect(readVideoLibrarySnapshot().notes['rmvsIviezrg']).toBe('halo = xin chào ');
      expect(saveVideoNote('rmvsIviezrg', '   ')).toBe('');
      expect(readVideoLibrarySnapshot().notes['rmvsIviezrg']).toBeUndefined();

      saveVideoNote('R2P7pqWHvyQ', 'Custom note');
      expect(removeCustomVideo('R2P7pqWHvyQ')).toBe(true);
      const afterRemove = readVideoLibrarySnapshot();
      expect(afterRemove.customVideos).toEqual([]);
      expect(afterRemove.savedIds).toEqual([]);
      expect(afterRemove.notes['R2P7pqWHvyQ']).toBeUndefined();
      expect(eventListener).toHaveBeenCalled();

      const callsBeforeStorage = listener.mock.calls.length;
      window.dispatchEvent(new StorageEvent('storage', { key: VIDEO_LIBRARY_STORAGE_KEY }));
      expect(listener.mock.calls.length).toBe(callsBeforeStorage + 1);
    } finally {
      unsubscribe();
      window.removeEventListener(VIDEO_LIBRARY_EVENT, eventListener);
    }
  });

  it('recovers safely from malformed or tampered localStorage payloads', () => {
    window.localStorage.setItem(VIDEO_LIBRARY_STORAGE_KEY, '{broken json');
    expect(readVideoLibrarySnapshot()).toBe(EMPTY_VIDEO_LIBRARY_SNAPSHOT);

    window.localStorage.setItem(
      VIDEO_LIBRARY_STORAGE_KEY,
      JSON.stringify({
        customVideos: [
          { id: 'javascript:alert(1)', title: 'Evil' },
          { id: 'R2P7pqWHvyQ', title: 'Valid custom', topic: 'invalid-topic', level: 'z9' },
        ],
        savedIds: ['rmvsIviezrg', 'not-an-id', 'rmvsIviezrg'],
        watchedIds: ['-NrSATT7Y7M', 123],
        notes: { rmvsIviezrg: 'Keep me', bad: 'Drop me', '-NrSATT7Y7M': '   ' },
      }),
    );

    const parsed = readVideoLibrarySnapshot();
    expect(parsed.customVideos).toHaveLength(1);
    expect(parsed.customVideos[0]).toMatchObject({
      id: 'R2P7pqWHvyQ',
      title: 'Valid custom',
      channel: 'YouTube',
      topic: 'lessons',
      level: 'a1',
      isCustom: true,
    });
    expect(parsed.savedIds).toEqual(['rmvsIviezrg']);
    expect(parsed.watchedIds).toEqual(['-NrSATT7Y7M']);
    expect(parsed.notes).toEqual({ rmvsIviezrg: 'Keep me' });
  });
});

describe('Yumi Assistant /videos guide', () => {
  it('cites /videos when learners ask where to watch Bislama videos in Vietnamese or English', async () => {
    const viGuides = findGuides('xem video tiếng Bislama ở đâu?', 'vi');
    expect(viGuides[0]).toMatchObject({ id: 'videos', href: '/videos' });

    const reply = await askYumi('xem video tiếng Bislama ở đâu?', 'vi');
    expect(reply).toMatchObject({
      status: 'guide',
      mode: 'keyword',
      sources: [{ id: 'videos', href: '/videos' }],
    });

    const enGuides = findGuides('Where can I watch Bislama videos on YouTube?', 'en');
    expect(enGuides[0]).toMatchObject({ id: 'videos', href: '/videos' });

    const wikitonguesGuides = findGuides('wikitongues', 'en');
    expect(wikitonguesGuides[0]).toMatchObject({ id: 'videos', href: '/videos' });

    const mistakesGuides = findGuides('Toi xem lai nhung cau da lam sai o dau?', 'vi');
    expect(mistakesGuides[0]).toMatchObject({ id: 'mistakes', href: '/review/mistakes' });
  });
});
