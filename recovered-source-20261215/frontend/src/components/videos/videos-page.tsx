'use client';

import { QueryClientContext } from '@tanstack/react-query';
import Image from 'next/image';
import { useCallback, useContext, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import {
  BookmarkIcon,
  CheckIcon,
  PlayIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
  VideoIcon,
} from '@/components/ui/icons';
import { playChime } from '@/features/audio/tactile-chimes';
import { currentUserKey, type User } from '@/features/auth/hooks';
import { recordDailyQuestProgress } from '@/features/learn/daily-quests';
import { buildGlossIndex } from '@/features/study/gloss-index';
import {
  CURATED_BISLAMA_VIDEOS,
  type BislamaVideo,
  type VideoTopic,
} from '@/features/videos/catalog';
import {
  EMPTY_VIDEO_LIBRARY_SNAPSHOT,
  readVideoLibrarySnapshot,
  removeCustomVideo,
  saveVideoNote,
  subscribeVideoLibrary,
  toggleSavedVideo,
  toggleWatchedVideo,
} from '@/features/videos/storage';
import {
  countVideosByTopic,
  filterBislamaVideos,
  formatVideoDuration,
  mergeVideoCatalog,
  type VideoDurationFilter,
  type VideoLevelFilter,
  type VideoTopicFilter,
} from '@/features/videos/youtube';
import type { AppLocale } from '@/i18n/routing';
import { VideoCover } from './video-cover';
import { CustomVideoForm } from './custom-video-form';
import { VideoPlayerPanel } from './video-player-panel';
import art from './video-discovery.module.css';

const TOPIC_FILTERS: readonly {
  id: VideoTopicFilter;
  labelKey:
    | 'topicAll'
    | 'topicGreetings'
    | 'topicLessons'
    | 'topicNative'
    | 'topicCulture'
    | 'topicSaved';
}[] = [
  { id: 'all', labelKey: 'topicAll' },
  { id: 'greetings', labelKey: 'topicGreetings' },
  { id: 'lessons', labelKey: 'topicLessons' },
  { id: 'native', labelKey: 'topicNative' },
  { id: 'culture', labelKey: 'topicCulture' },
  { id: 'saved', labelKey: 'topicSaved' },
];

const CARD_TOPIC_LABEL_KEY: Record<
  VideoTopic,
  'topicGreetings' | 'topicLessons' | 'topicNative' | 'topicCulture'
> = {
  greetings: 'topicGreetings',
  lessons: 'topicLessons',
  native: 'topicNative',
  culture: 'topicCulture',
};

function parseLevelFilter(value: string): VideoLevelFilter {
  if (value === 'a1' || value === 'a2' || value === 'b1') return value;
  return 'all';
}

function parseDurationFilter(value: string): VideoDurationFilter {
  if (value === 'short' || value === 'medium' || value === 'long') return value;
  return 'all';
}

const getServerLibrarySnapshot = () => EMPTY_VIDEO_LIBRARY_SNAPSHOT;
const getServerUserId = () => null;

function useOptionalUserId(): string | null {
  const queryClient = useContext(QueryClientContext);
  const subscribe = useCallback(
    (onStoreChange: () => void) => (
      queryClient ? queryClient.getQueryCache().subscribe(onStoreChange) : () => {}
    ),
    [queryClient],
  );
  const getSnapshot = useCallback(() => {
    const user = queryClient?.getQueryData<User | null>(currentUserKey);
    return user?.id ?? null;
  }, [queryClient]);

  return useSyncExternalStore(subscribe, getSnapshot, getServerUserId);
}

type VideoLibraryCardProps = {
  video: BislamaVideo;
  locale: AppLocale;
  isActive: boolean;
  isSaved: boolean;
  isWatched: boolean;
  onSelect: (video: BislamaVideo) => void;
  onToggleSaved: (videoId: string) => void;
  onDeleteCustom: (videoId: string) => void;
};

function VideoLibraryCard({
  video,
  locale,
  isActive,
  isSaved,
  isWatched,
  onSelect,
  onToggleSaved,
  onDeleteCustom,
}: VideoLibraryCardProps) {
  const t = useTranslations('videos');
  const titleId = useId();
  const durationLabel = formatVideoDuration(video.durationSec);
  const summary = locale === 'en' ? video.summaryEn || video.summaryVi : video.summaryVi || video.summaryEn;

  return (
    <article className="videos-card" data-active={isActive ? 'true' : undefined}>
      <button
        type="button"
        className="videos-card-select"
        aria-labelledby={titleId}
        aria-pressed={isActive}
        onClick={() => onSelect(video)}
      >
        <div className="videos-card-thumb">
          <VideoCover topic={video.topic} />

          <div className="videos-card-thumb-top">
            <div className="videos-card-thumb-left">
              <span className="videos-badge-overlay videos-badge-level">
                {video.level.toUpperCase()}
              </span>
              {video.isCustom && (
                <span className="videos-badge-overlay videos-badge-custom">
                  {t('customBadge')}
                </span>
              )}
            </div>
            {isWatched && (
              <span className="videos-badge-overlay videos-badge-watched">
                <CheckIcon className="videos-btn-icon" />
                <span>{t('watched')}</span>
              </span>
            )}
          </div>

          <span className="videos-card-play-pill" aria-hidden="true">
            <PlayIcon className="videos-card-play-icon" />
          </span>

          <span className="videos-card-duration mono-value">
            {durationLabel ?? t('durationUnknown')}
          </span>
        </div>

        <div className="videos-card-body">
          <h3 id={titleId} className="videos-card-title">{video.title}</h3>
          <p className="videos-card-channel">
            {t('channelCredit', { channel: video.channel })}
          </p>
          {summary && <p className="videos-card-summary">{summary}</p>}
        </div>
      </button>

      <div className="videos-card-foot">
        <span className="chip">{t(CARD_TOPIC_LABEL_KEY[video.topic])}</span>
        <div className="videos-card-actions">
          <button
            type="button"
            className="videos-card-icon-btn"
            aria-pressed={isSaved}
            aria-label={`${isSaved ? t('saved') : t('save')}: ${video.title}`}
            onClick={() => onToggleSaved(video.id)}
          >
            <BookmarkIcon className="videos-btn-icon" />
          </button>
          {video.isCustom && (
            <button
              type="button"
              className="videos-card-icon-btn videos-card-delete-btn"
              aria-label={`${t('deleteCustom')}: ${video.title}`}
              onClick={() => onDeleteCustom(video.id)}
            >
              <TrashIcon className="videos-btn-icon" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export function VideosPage({ locale }: { locale: AppLocale }) {
  const t = useTranslations('videos');
  const formId = useId();
  const searchId = useId();
  const levelId = useId();
  const durationId = useId();
  const playerRef = useRef<HTMLElement | null>(null);
  const addTriggerRef = useRef<HTMLButtonElement | null>(null);

  const userId = useOptionalUserId();
  const library = useSyncExternalStore(
    subscribeVideoLibrary,
    readVideoLibrarySnapshot,
    getServerLibrarySnapshot,
  );

  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState<VideoTopicFilter>('all');
  const [level, setLevel] = useState<VideoLevelFilter>('all');
  const [duration, setDuration] = useState<VideoDurationFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(
    CURATED_BISLAMA_VIDEOS[0]?.id ?? null,
  );
  const [playingVideoId, setPlayingVideoId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const glossIndex = useMemo(() => buildGlossIndex({ lang: 'bi' }), []);
  const savedSet = useMemo(() => new Set(library.savedIds), [library.savedIds]);
  const watchedSet = useMemo(() => new Set(library.watchedIds), [library.watchedIds]);

  const allVideos = useMemo(
    () => mergeVideoCatalog(library.customVideos, CURATED_BISLAMA_VIDEOS),
    [library.customVideos],
  );

  const topicCounts = useMemo(
    () => countVideosByTopic(allVideos, savedSet),
    [allVideos, savedSet],
  );

  const filteredVideos = useMemo(
    () => filterBislamaVideos(allVideos, {
      topic,
      level,
      duration,
      query,
      savedIds: savedSet,
    }),
    [allVideos, topic, level, duration, query, savedSet],
  );

  const selectedInFiltered = selectedId
    ? filteredVideos.find((video) => video.id === selectedId) ?? null
    : null;
  const selectedInAll = selectedId
    ? allVideos.find((video) => video.id === selectedId) ?? null
    : null;

  const activeVideo = selectedInFiltered
    ?? (playingVideoId && selectedInAll && selectedInAll.id === playingVideoId ? selectedInAll : null)
    ?? filteredVideos[0]
    ?? selectedInAll
    ?? allVideos[0]
    ?? null;

  function scrollPlayerIntoView() {
    if (typeof window === 'undefined' || !playerRef.current) return;
    const prefersReduced = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (typeof playerRef.current.scrollIntoView === 'function') {
      playerRef.current.scrollIntoView({
        behavior: prefersReduced ? 'auto' : 'smooth',
        block: 'nearest',
      });
    }
  }

  function handleSelectVideo(video: BislamaVideo) {
    setSelectedId(video.id);
    if (playingVideoId !== video.id) {
      setPlayingVideoId(null);
    }
    scrollPlayerIntoView();
  }

  function handlePlayVideo(video: BislamaVideo) {
    setSelectedId(video.id);
    setPlayingVideoId(video.id);
    recordDailyQuestProgress('audio', userId);
    toggleWatchedVideo(video.id, true);
    playChime('tileTap');
  }

  function handleToggleSaved(videoId: string) {
    toggleSavedVideo(videoId);
    playChime('tileTap');
  }

  function handleToggleWatched(videoId: string) {
    toggleWatchedVideo(videoId);
    playChime('tileTap');
  }

  function handleSaveNote(videoId: string, value: string) {
    saveVideoNote(videoId, value);
  }

  function handleCustomVideoAdded(video: BislamaVideo) {
    setQuery('');
    setTopic('all');
    setLevel('all');
    setDuration('all');
    setSelectedId(video.id);
    setPlayingVideoId(null);
    setFormOpen(false);
    playChime('correct');
    scrollPlayerIntoView();
  }

  function handleDeleteCustomVideo(videoId: string) {
    removeCustomVideo(videoId);
    if (playingVideoId === videoId) {
      setPlayingVideoId(null);
    }
    if (selectedId === videoId) {
      const next = filteredVideos.find((item) => item.id !== videoId)
        ?? allVideos.find((item) => item.id !== videoId)
        ?? null;
      setSelectedId(next?.id ?? null);
    }
    playChime('tileTap');
  }

  function handleResetFilters() {
    setQuery('');
    setTopic('all');
    setLevel('all');
    setDuration('all');
  }

  function handleCloseForm() {
    setFormOpen(false);
    addTriggerRef.current?.focus();
  }

  return (
    <section className="videos-page stack-large" aria-labelledby="videos-page-heading">
      <header className={art.hero}>
        <h1 id="videos-page-heading">{t('title')}</h1>
        <p>{t('subtitle')}</p>
        <div className="videos-header-actions">
          <button
            ref={addTriggerRef}
            type="button"
            className="button button-primary"
            aria-expanded={formOpen}
            aria-controls={formOpen ? formId : undefined}
            onClick={() => setFormOpen((open) => !open)}
          >
            <PlusIcon className="videos-btn-icon" />
            <span>{t('addCustomBtn')}</span>
          </button>
        </div>
        <Image alt="" aria-hidden="true" unoptimized width={320} height={200} loading="eager"
          src="/images/yumi-atlas/activity-cinema.svg" />
      </header>

      {formOpen && (
        <CustomVideoForm
          id={formId}
          onAdded={handleCustomVideoAdded}
          onCancel={handleCloseForm}
        />
      )}

      {activeVideo && (
        <VideoPlayerPanel
          video={activeVideo}
          locale={locale}
          isPlaying={playingVideoId === activeVideo.id}
          isSaved={savedSet.has(activeVideo.id)}
          isWatched={watchedSet.has(activeVideo.id)}
          note={library.notes[activeVideo.id] ?? ''}
          glossIndex={glossIndex}
          sectionRef={playerRef}
          onPlay={handlePlayVideo}
          onToggleSaved={handleToggleSaved}
          onToggleWatched={handleToggleWatched}
          onSaveNote={handleSaveNote}
          onDeleteCustom={activeVideo.isCustom ? handleDeleteCustomVideo : undefined}
        />
      )}

      <div className="panel videos-controls">
        <div className="videos-filter-row">
          <div className="field videos-search-field">
            <label htmlFor={searchId}>{t('searchLabel')}</label>
            <div className="videos-search-wrap">
              <SearchIcon className="videos-search-icon" />
              <input
                id={searchId}
                type="search"
                data-shortcut-search="true"
                className="control videos-search-input"
                value={query}
                placeholder={t('searchPlaceholder')}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor={levelId}>{t('levelLabel')}</label>
            <select
              id={levelId}
              className="control"
              value={level}
              onChange={(event) => setLevel(parseLevelFilter(event.target.value))}
            >
              <option value="all">{t('levelAll')}</option>
              <option value="a1">{t('levelA1')}</option>
              <option value="a2">{t('levelA2')}</option>
              <option value="b1">{t('levelB1')}</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor={durationId}>{t('durationLabel')}</label>
            <select
              id={durationId}
              className="control"
              value={duration}
              onChange={(event) => setDuration(parseDurationFilter(event.target.value))}
            >
              <option value="all">{t('durationAll')}</option>
              <option value="short">{t('durationShort')}</option>
              <option value="medium">{t('durationMedium')}</option>
              <option value="long">{t('durationLong')}</option>
            </select>
          </div>
        </div>

        <div className="videos-rail-row">
          <div
            className="videos-topic-rail"
            role="group"
            aria-label={t('topicFilterLabel')}
          >
            {TOPIC_FILTERS.map((item) => {
              const active = topic === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className="videos-topic-pill"
                  aria-pressed={active}
                  onClick={() => setTopic(item.id)}
                >
                  <span>{t(item.labelKey)}</span>
                  <span className="videos-topic-count mono-value">
                    {topicCounts[item.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="videos-results-count mono-value" aria-live="polite">
            {t('resultsCount', { count: filteredVideos.length })}
          </p>
        </div>
      </div>

      {filteredVideos.length > 0 ? (
        <div className="videos-grid">
          {filteredVideos.map((video) => (
            <VideoLibraryCard
              key={video.id}
              video={video}
              locale={locale}
              isActive={activeVideo?.id === video.id}
              isSaved={savedSet.has(video.id)}
              isWatched={watchedSet.has(video.id)}
              onSelect={handleSelectVideo}
              onToggleSaved={handleToggleSaved}
              onDeleteCustom={handleDeleteCustomVideo}
            />
          ))}
        </div>
      ) : (
        <div className="panel videos-empty" role="status" aria-live="polite">
          <VideoIcon className="videos-empty-icon" />
          <h2>{t('emptyTitle')}</h2>
          <p className="videos-empty-body">{t('emptyBody')}</p>
          <button
            type="button"
            className="button button-primary"
            onClick={handleResetFilters}
          >
            {t('resetFilters')}
          </button>
        </div>
      )}
    </section>
  );
}
