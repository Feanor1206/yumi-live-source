'use client';

import { useId, useState, type RefObject } from 'react';
import { useTranslations } from 'next-intl';
import { GlossableText } from '@/components/study/glossable-text';
import {
  BookmarkIcon,
  ChatIcon,
  CheckIcon,
  ExternalLinkIcon,
  PlayIcon,
  TrashIcon,
} from '@/components/ui/icons';
import { YumiChatLink } from '@/components/yumi/yumi-chat-link';
import type { GlossIndex } from '@/features/study/gloss-index';
import type { BislamaVideo, VideoTopic } from '@/features/videos/catalog';
import {
  buildYouTubeEmbedUrl,
  buildYouTubeWatchUrl,
  formatVideoDuration,
} from '@/features/videos/youtube';
import type { AppLocale } from '@/i18n/routing';
import { VideoCover } from './video-cover';

const TOPIC_LABEL_KEY: Record<
  VideoTopic,
  'topicGreetings' | 'topicLessons' | 'topicNative' | 'topicCulture'
> = {
  greetings: 'topicGreetings',
  lessons: 'topicLessons',
  native: 'topicNative',
  culture: 'topicCulture',
};

function getSafeExternalUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export type VideoPlayerPanelProps = {
  video: BislamaVideo;
  locale: AppLocale;
  isPlaying: boolean;
  isSaved: boolean;
  isWatched: boolean;
  note: string;
  glossIndex: GlossIndex;
  sectionRef?: RefObject<HTMLElement | null>;
  onPlay: (video: BislamaVideo) => void;
  onToggleSaved: (videoId: string) => void;
  onToggleWatched: (videoId: string) => void;
  onSaveNote: (videoId: string, value: string) => void;
  onDeleteCustom?: (videoId: string) => void;
};

export function VideoPlayerPanel({
  video,
  locale,
  isPlaying,
  isSaved,
  isWatched,
  note,
  glossIndex,
  sectionRef,
  onPlay,
  onToggleSaved,
  onToggleWatched,
  onSaveNote,
  onDeleteCustom,
}: VideoPlayerPanelProps) {
  const t = useTranslations('videos');
  const headingId = useId();
  const notesId = useId();
  const [savedNoticeId, setSavedNoticeId] = useState<string | null>(null);

  const watchUrl = buildYouTubeWatchUrl(video.id);
  const embedUrl = buildYouTubeEmbedUrl(video.id, { autoplay: true, uiLang: locale });
  const durationLabel = formatVideoDuration(video.durationSec);
  const summary = locale === 'en' ? video.summaryEn || video.summaryVi : video.summaryVi || video.summaryEn;
  const channelHref = getSafeExternalUrl(video.channelUrl);
  const askQuery = video.relatedTerms[0] ?? video.title;
  const showSavedNotice = savedNoticeId === video.id;

  return (
    <section
      ref={sectionRef}
      className="videos-theatre"
      aria-labelledby={headingId}
    >
      <div className="panel videos-player-card">
        <div className="videos-frame">
          {isPlaying ? (
            <iframe
              className="videos-iframe"
              src={embedUrl}
              title={video.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          ) : (
            <div className="videos-facade">
              <VideoCover topic={video.topic} waiting />

              <div className="videos-facade-scrim" aria-hidden="true" />

              <div className="videos-facade-top">
                <div className="videos-facade-badges">
                  <span className="videos-badge-overlay videos-badge-level">
                    {video.level.toUpperCase()}
                  </span>
                  {video.isCustom && (
                    <span className="videos-badge-overlay videos-badge-custom">
                      {t('customBadge')}
                    </span>
                  )}
                  {isWatched && (
                    <span className="videos-badge-overlay videos-badge-watched">
                      <CheckIcon className="videos-btn-icon" />
                      <span>{t('watched')}</span>
                    </span>
                  )}
                </div>
                <span className="videos-badge-overlay mono-value">
                  {durationLabel ?? t('durationUnknown')}
                </span>
              </div>

              <button
                type="button"
                className="videos-play-btn"
                aria-label={t('playVideo', { title: video.title })}
                onClick={() => onPlay(video)}
              >
                <PlayIcon className="videos-play-icon" />
                <span>{t('clickToPlay')}</span>
              </button>

              <p className="videos-privacy-bar">
                <span>{t('privacyNote')}</span>
              </p>
            </div>
          )}
        </div>

        <div className="videos-player-meta">
          <div className="videos-player-pills">
            <span className="chip">{t(TOPIC_LABEL_KEY[video.topic])}</span>
            <span className="videos-level-chip">{video.level.toUpperCase()}</span>
            {durationLabel && (
              <span className="videos-level-chip mono-value">{durationLabel}</span>
            )}
            {video.isCustom && (
              <span className="videos-level-chip">{t('customBadge')}</span>
            )}
          </div>

          <h2 id={headingId} className="videos-player-title">{video.title}</h2>

          <p className="videos-player-channel">
            {channelHref ? (
              <a
                href={channelHref}
                target="_blank"
                rel="noopener noreferrer"
                className="text-link"
              >
                {t('channelCredit', { channel: video.channel })}
              </a>
            ) : (
              t('channelCredit', { channel: video.channel })
            )}
          </p>

          {summary && <p className="videos-player-summary">{summary}</p>}
        </div>

        <div className="videos-actions">
          <a
            href={watchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="videos-action-btn"
          >
            <ExternalLinkIcon className="videos-btn-icon" />
            <span>{t('openOnYouTube')}</span>
          </a>

          <button
            type="button"
            className="videos-action-btn"
            aria-pressed={isSaved}
            onClick={() => onToggleSaved(video.id)}
          >
            <BookmarkIcon className="videos-btn-icon" />
            <span>{isSaved ? t('saved') : t('save')}</span>
          </button>

          <button
            type="button"
            className="videos-action-btn"
            aria-pressed={isWatched}
            onClick={() => onToggleWatched(video.id)}
          >
            <CheckIcon className="videos-btn-icon" />
            <span>{isWatched ? t('watched') : t('markWatched')}</span>
          </button>

          <YumiChatLink
            href={`/assistant?q=${encodeURIComponent(askQuery)}`}
            query={askQuery}
            mode="ask"
            className="videos-action-btn videos-ask-btn"
          >
            <ChatIcon className="videos-btn-icon" />
            <span>{t('askYumi')}</span>
          </YumiChatLink>

          {video.isCustom && onDeleteCustom && (
            <button
              type="button"
              className="videos-action-btn videos-delete-btn"
              onClick={() => onDeleteCustom(video.id)}
            >
              <TrashIcon className="videos-btn-icon" />
              <span>{t('deleteCustom')}</span>
            </button>
          )}
        </div>
      </div>

      <aside
        className="panel videos-companion"
        aria-label={video.relatedTerms.length > 0 ? t('relatedVocab') : t('notesTitle')}
      >
        {video.relatedTerms.length > 0 && (
          <div className="videos-companion-section">
            <h3 className="videos-companion-heading">{t('relatedVocab')}</h3>
            <ul className="videos-terms-list">
              {video.relatedTerms.map((term) => (
                <li key={term} className="videos-term-chip">
                  <GlossableText text={term} lang="bi" index={glossIndex} />
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="videos-companion-section">
          <div className="videos-notes-head">
            <label htmlFor={notesId} className="videos-companion-heading">
              {t('notesTitle')}
            </label>
            <span className="videos-notes-status" role="status" aria-live="polite">
              {showSavedNotice && (
                <>
                  <CheckIcon className="videos-btn-icon" />
                  <span>{t('notesSaved')}</span>
                </>
              )}
            </span>
          </div>
          <textarea
            id={notesId}
            className="control videos-notes-input"
            rows={4}
            value={note}
            placeholder={t('notesPlaceholder')}
            onChange={(event) => {
              onSaveNote(video.id, event.target.value);
              setSavedNoticeId(video.id);
            }}
          />
        </div>
      </aside>
    </section>
  );
}
