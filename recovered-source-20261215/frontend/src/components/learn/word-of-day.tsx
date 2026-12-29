'use client';

import { useId, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { SampleWordEntry } from '@/features/content/samples';
import { useLesson } from '@/features/learn/hooks';
import { useClipAudio } from '@/features/speech/use-clip-audio';
import { BookOpenIcon, VolumeIcon } from '@/components/ui/icons';
import { YumiBird } from '@/components/yumi/art';

function capitalize(value: string) {
  return value ? value[0].toUpperCase() + value.slice(1) : value;
}

export function WordOfDayView({ entry }: { entry: SampleWordEntry }) {
  const t = useTranslations('learn');
  const common = useTranslations('common');
  const { playingUrl, toggle } = useClipAudio();
  const [revealed, setRevealed] = useState(false);
  const meaningId = useId();
  const playing = !!entry.audioUrl && playingUrl === entry.audioUrl;

  return (
    <section className="yumi-card yumi-word-card" aria-labelledby="word-of-day-heading">
      <div className="yumi-word-header">
        <BookOpenIcon className="yumi-word-book" />
        <h2 id="word-of-day-heading" className="yumi-card-title">{t('wordOfDay')}</h2>
      </div>
      <div className="yumi-word-body">
        <div className="yumi-word-copy">
          <div className="yumi-word-deck" data-open={revealed}>
            <div className="yumi-word-top">
              <div className="yumi-word-sheet">
                <span className="yumi-word-index"><i aria-hidden="true">01</i>{common(entry.lang)}</span>
                <p className="yumi-word-term" lang={entry.lang}>{entry.word}</p>
              </div>
            </div>
            {revealed && <div id={meaningId} className="yumi-word-slip">
              <span className="yumi-word-index"><i aria-hidden="true">02</i>{common(entry.meaningLang)}</span>
              <p className="yumi-word-meaning" lang={entry.meaningLang}>{entry.meaning}</p>
            </div>}
          </div>
          <span className="sr-only" role="status">
            {revealed ? t('meaningRevealed', { meaning: entry.meaning }) : t('meaningHidden')}
          </span>
          <div className="yumi-word-flip-row">
            <button
              type="button"
              className="yumi-word-flip-btn"
              aria-expanded={revealed}
              aria-controls={revealed ? meaningId : undefined}
              onClick={() => setRevealed((current) => !current)}
            >
              {t(revealed ? 'hideMeaning' : 'revealMeaning')}
            </button>
          </div>
        </div>
        {entry.audioUrl && <button
          type="button"
          className={playing ? 'yumi-audio-btn yumi-audio-playing' : 'yumi-audio-btn'}
          aria-label={t(playing ? 'stopWord' : 'playWord')}
          aria-pressed={playing}
          onClick={() => toggle(entry.audioUrl)}
        >
          <VolumeIcon className="yumi-audio-icon" />
          <span className="yumi-word-led" aria-hidden="true" />
        </button>}
      </div>
      <div className="yumi-word-parrot" data-listening={playing} data-revealed={revealed} aria-hidden="true">
        <YumiBird pose="listen" className="yumi-word-parrot-img" />
      </div>
    </section>
  );
}

function LessonWordLoader({
  lessonId,
  locale,
  targetLang,
  fallback,
}: {
  lessonId: string;
  locale: string;
  targetLang: string;
  fallback?: SampleWordEntry;
}) {
  const lesson = useLesson(lessonId);
  const entry = useMemo<SampleWordEntry | null>(() => {
    const vocab = lesson.data?.vocabulary ?? [];
    const preferred = vocab.find((concept) =>
      concept.expressions.some((expr) => expr.lang === 'bi' && expr.text.toLowerCase().includes('tankyu')),
    ) ?? vocab[0];
    if (!preferred) return fallback ?? null;
    const primaryTarget = preferred.expressions.find((expr) => expr.lang === targetLang && expr.is_primary)
      ?? preferred.expressions.find((expr) => expr.lang === 'bi' && expr.is_primary)
      ?? preferred.expressions[0];
    if (!primaryTarget) return fallback ?? null;
    const translation = preferred.expressions.find((expr) => expr.lang !== primaryTarget.lang && expr.is_primary);
    const english = locale === 'en' && primaryTarget.lang === 'bi' && !!preferred.gloss_en;
    return {
      word: capitalize(primaryTarget.text),
      meaning: capitalize((english ? preferred.gloss_en : translation?.text) ?? preferred.gloss_en ?? ''),
      lang: primaryTarget.lang,
      meaningLang: english ? 'en' : translation?.lang ?? 'en',
      audioUrl: primaryTarget.audio[0]?.url,
    };
  }, [fallback, lesson.data, locale, targetLang]);

  if (!entry) return null;
  return <WordOfDayView key={entry.audioUrl ?? entry.word} entry={entry} />;
}

export function WordOfDayCard({
  lessonId,
  locale,
  targetLang,
  fallback,
}: {
  lessonId?: string;
  locale: string;
  targetLang: string;
  fallback?: SampleWordEntry;
}) {
  if (!lessonId) return fallback ? <WordOfDayView entry={fallback} /> : null;
  return <LessonWordLoader lessonId={lessonId} locale={locale} targetLang={targetLang} fallback={fallback} />;
}
