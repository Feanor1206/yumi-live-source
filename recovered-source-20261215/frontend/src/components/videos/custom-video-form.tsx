'use client';

import { useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useTranslations } from 'next-intl';
import { CheckIcon, PlusIcon, VideoIcon } from '@/components/ui/icons';
import {
  VIDEO_LEVELS,
  VIDEO_TOPICS,
  type BislamaVideo,
  type VideoLevel,
  type VideoTopic,
} from '@/features/videos/catalog';
import { addCustomVideo } from '@/features/videos/storage';
import { buildYouTubeThumbnailUrl, parseYouTubeVideoId } from '@/features/videos/youtube';

const TOPIC_LABEL_KEY: Record<
  VideoTopic,
  'topicGreetings' | 'topicLessons' | 'topicNative' | 'topicCulture'
> = {
  greetings: 'topicGreetings',
  lessons: 'topicLessons',
  native: 'topicNative',
  culture: 'topicCulture',
};

const LEVEL_LABEL_KEY: Record<VideoLevel, 'levelA1' | 'levelA2' | 'levelB1'> = {
  a1: 'levelA1',
  a2: 'levelA2',
  b1: 'levelB1',
};

function parseVideoTopic(value: string): VideoTopic {
  if (value === 'greetings' || value === 'lessons' || value === 'native' || value === 'culture') {
    return value;
  }
  return 'lessons';
}

function parseVideoLevel(value: string): VideoLevel {
  if (value === 'a1' || value === 'a2' || value === 'b1') return value;
  return 'a1';
}

export type CustomVideoFormProps = {
  id: string;
  onAdded: (video: BislamaVideo) => void;
  onCancel: () => void;
};

export function CustomVideoForm({ id, onAdded, onCancel }: CustomVideoFormProps) {
  const t = useTranslations('videos');
  const headingId = useId();
  const urlId = useId();
  const urlErrorId = useId();
  const titleId = useId();
  const titleErrorId = useId();
  const channelId = useId();
  const topicId = useId();
  const levelId = useId();

  const urlInputRef = useRef<HTMLInputElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [channelInput, setChannelInput] = useState('');
  const [topic, setTopic] = useState<VideoTopic>('lessons');
  const [level, setLevel] = useState<VideoLevel>('a1');
  const [urlTouched, setUrlTouched] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [failedPreviewId, setFailedPreviewId] = useState<string | null>(null);

  const parsedId = parseYouTubeVideoId(urlInput);
  const trimmedTitle = titleInput.trim();
  const showUrlError = parsedId === null && (submitted || (urlTouched && urlInput.trim().length > 0));
  const showTitleError = submitted && trimmedTitle.length === 0;
  const previewUrl = parsedId ? buildYouTubeThumbnailUrl(parsedId) : null;
  const showPreviewFallback = parsedId !== null && failedPreviewId === parsedId;

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onCancel();
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);

    if (!parsedId) {
      urlInputRef.current?.focus();
      return;
    }
    if (!trimmedTitle) {
      titleInputRef.current?.focus();
      return;
    }

    const created = addCustomVideo({
      urlOrId: urlInput,
      title: trimmedTitle,
      channel: channelInput.trim() || undefined,
      topic,
      level,
    });
    if (!created) {
      urlInputRef.current?.focus();
      return;
    }
    onAdded(created);
  }

  return (
    <section
      id={id}
      className="panel videos-custom-panel"
      aria-labelledby={headingId}
      onKeyDown={handleKeyDown}
    >
      <div className="videos-custom-head">
        <h2 id={headingId}>{t('addCustomTitle')}</h2>
      </div>

      <form className="videos-custom-form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor={urlId}>{t('urlLabel')}</label>
          <input
            ref={urlInputRef}
            id={urlId}
            type="text"
            inputMode="url"
            autoComplete="off"
            className="control"
            value={urlInput}
            placeholder={t('urlPlaceholder')}
            aria-invalid={showUrlError ? 'true' : undefined}
            aria-describedby={showUrlError ? urlErrorId : undefined}
            required
            onChange={(event) => setUrlInput(event.target.value)}
            onBlur={() => setUrlTouched(true)}
          />
          {showUrlError && (
            <p id={urlErrorId} role="alert" className="field-error">
              {t('urlError')}
            </p>
          )}
        </div>

        {parsedId && previewUrl && (
          <div className="videos-custom-preview" aria-live="polite">
            <div className="videos-custom-preview-thumb">
              {showPreviewFallback ? (
                <div className="videos-thumb-fallback" aria-hidden="true">
                  <VideoIcon className="videos-thumb-fallback-icon" />
                </div>
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element -- External YouTube preview thumbnail with runtime onError fallback. */
                <img
                  src={previewUrl}
                  alt={trimmedTitle || parsedId}
                  loading="eager"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="videos-thumb-img"
                  onError={() => setFailedPreviewId(parsedId)}
                />
              )}
            </div>
            <div className="videos-custom-preview-meta">
              <span className="chip">
                <CheckIcon className="videos-btn-icon" />
                <span className="mono-value">{parsedId}</span>
              </span>
              {trimmedTitle && (
                <p className="videos-custom-preview-title">{trimmedTitle}</p>
              )}
            </div>
          </div>
        )}

        <div className="videos-custom-grid">
          <div className="field">
            <label htmlFor={titleId}>{t('titleLabel')}</label>
            <input
              ref={titleInputRef}
              id={titleId}
              type="text"
              className="control"
              value={titleInput}
              placeholder={t('titlePlaceholder')}
              maxLength={140}
              aria-invalid={showTitleError ? 'true' : undefined}
              aria-describedby={showTitleError ? titleErrorId : undefined}
              required
              onChange={(event) => setTitleInput(event.target.value)}
            />
            {showTitleError && (
              <p id={titleErrorId} role="alert" className="field-error">
                {t('titleError')}
              </p>
            )}
          </div>

          <div className="field">
            <label htmlFor={channelId}>{t('channelLabel')}</label>
            <input
              id={channelId}
              type="text"
              className="control"
              value={channelInput}
              placeholder={t('channelPlaceholder')}
              maxLength={80}
              onChange={(event) => setChannelInput(event.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor={topicId}>{t('topicLabel')}</label>
            <select
              id={topicId}
              className="control"
              value={topic}
              onChange={(event) => setTopic(parseVideoTopic(event.target.value))}
            >
              {VIDEO_TOPICS.map((item) => (
                <option key={item} value={item}>
                  {t(TOPIC_LABEL_KEY[item])}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor={levelId}>{t('levelLabel')}</label>
            <select
              id={levelId}
              className="control"
              value={level}
              onChange={(event) => setLevel(parseVideoLevel(event.target.value))}
            >
              {VIDEO_LEVELS.map((item) => (
                <option key={item} value={item}>
                  {t(LEVEL_LABEL_KEY[item])}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="videos-custom-actions">
          <button type="submit" className="button button-primary">
            <PlusIcon className="videos-btn-icon" />
            <span>{t('saveCustom')}</span>
          </button>
          <button type="button" className="button button-secondary" onClick={onCancel}>
            {t('cancel')}
          </button>
        </div>
      </form>
    </section>
  );
}
