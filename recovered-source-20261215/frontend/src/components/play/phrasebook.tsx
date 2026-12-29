'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GlossableText } from '@/components/study/glossable-text';
import { Button } from '@/components/ui/button';
import { ClipAudioControls, type ClipAudioController } from '@/components/ui/clip-audio-controls';
import { BookmarkIcon, ChatIcon, CheckIcon, VolumeIcon } from '@/components/ui/icons';
import { YumiArtHeader, type YumiPose } from '@/components/yumi/art';
import { YumiChatLink } from '@/components/yumi/yumi-chat-link';
import { playChime } from '@/features/audio/tactile-chimes';
import { useCurrentUser } from '@/features/auth/hooks';
import {
  buildPhrasebookEntries,
  countPhrasebookByTheme,
  filterPhrasebookEntries,
  getPlayablePhrasebookEntries,
  toSavedWordInput,
  type PhrasebookCategory,
  type PhrasebookEntry,
  type PhrasebookTheme,
} from '@/features/play/phrasebook';
import { peaceCorpsAudio, peaceCorpsScript } from '@/features/play/voice-clips';
import { useClipAudio, type ToggleClipAudioOptions } from '@/features/speech/use-clip-audio';
import { buildGlossIndex } from '@/features/study/gloss-index';
import { useMyWords, type Concept } from '@/features/study/hooks';
import { useDeleteSavedWord, useSavedWords, useSaveWord } from '@/features/study/mnemonic-hooks';

const AUTOPLAY_PAUSE_MS = 650;

const THEME_FILTERS: ReadonlyArray<{ id: PhrasebookTheme; labelKey: 'filterAll' | 'filterHotel' | 'filterGreetings' | 'filterEveryday' }> = [
  { id: 'all', labelKey: 'filterAll' },
  { id: 'hotel', labelKey: 'filterHotel' },
  { id: 'greetings', labelKey: 'filterGreetings' },
  { id: 'everyday', labelKey: 'filterEveryday' },
];

const CATEGORY_LABEL_KEY: Record<PhrasebookCategory, 'filterHotel' | 'filterGreetings' | 'filterEveryday'> = {
  hotel: 'filterHotel',
  greetings: 'filterGreetings',
  everyday: 'filterEveryday',
};

export function Phrasebook() {
  const t = useTranslations('phrasebook');
  const callT = useTranslations('call');
  const locale = useLocale() === 'vi' ? 'vi' : 'en';

  const user = useCurrentUser().data;
  const wordsQuery = useMyWords(user?.active_course_id ?? null, 'weakest');
  const concepts = useMemo(() => {
    const byId = new Map<string, Concept>();
    for (const page of wordsQuery.data?.pages ?? []) {
      for (const concept of page.concepts) byId.set(concept.concept_id, concept);
    }
    return [...byId.values()];
  }, [wordsQuery.data]);

  const savedWordsQuery = useSavedWords(user?.id);
  const saveWordMutation = useSaveWord(user?.id);
  const deleteSavedWordMutation = useDeleteSavedWord(user?.id);
  const savedIds = useMemo(
    () => new Set((savedWordsQuery.data ?? []).map((item) => item.conceptId)),
    [savedWordsQuery.data],
  );

  const entries = useMemo(() => buildPhrasebookEntries(concepts), [concepts]);
  const counts = useMemo(() => countPhrasebookByTheme(entries), [entries]);
  const glossIndex = useMemo(() => buildGlossIndex({ concepts, lang: 'bi' }), [concepts]);

  const [theme, setTheme] = useState<PhrasebookTheme>('all');
  const [loopingEntryId, setLoopingEntryId] = useState<string | null>(null);
  const [autoplayActive, setAutoplayActive] = useState(false);
  const [autoplayEntryId, setAutoplayEntryId] = useState<string | null>(null);

  const visibleEntries = useMemo(() => filterPhrasebookEntries(entries, theme), [entries, theme]);
  const playableEntries = useMemo(() => getPlayablePhrasebookEntries(visibleEntries), [visibleEntries]);

  const audio = useClipAudio();
  const autoplayRunRef = useRef(0);
  const autoplayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cardRefs = useRef<Record<string, HTMLLIElement | null>>({});

  const clearAutoplayTimer = useCallback(() => {
    if (autoplayTimerRef.current !== null) {
      clearTimeout(autoplayTimerRef.current);
      autoplayTimerRef.current = null;
    }
  }, []);

  const stopAutoplay = useCallback(() => {
    autoplayRunRef.current += 1;
    clearAutoplayTimer();
    setAutoplayActive(false);
    setAutoplayEntryId(null);
    audio.stop();
  }, [audio, clearAutoplayTimer]);

  useEffect(() => () => {
    autoplayRunRef.current += 1;
    clearAutoplayTimer();
  }, [clearAutoplayTimer]);

  const startAutoplay = useCallback(() => {
    if (playableEntries.length === 0) return;

    const runId = autoplayRunRef.current + 1;
    autoplayRunRef.current = runId;
    clearAutoplayTimer();
    setLoopingEntryId(null);
    audio.setLooping(false);
    audio.stop();
    setAutoplayActive(true);

    const playAt = (index: number) => {
      if (autoplayRunRef.current !== runId) return;
      const entry = playableEntries[index];
      if (!entry?.audioUrl) {
        setAutoplayActive(false);
        setAutoplayEntryId(null);
        return;
      }

      setAutoplayEntryId(entry.id);
      const node = cardRefs.current[entry.id];
      if (node && typeof node.scrollIntoView === 'function') {
        const reduceMotion = typeof window !== 'undefined'
          && typeof window.matchMedia === 'function'
          && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        node.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
      }

      audio.toggle(entry.audioUrl, {
        rate: 1,
        loop: false,
        onEnded: () => {
          if (autoplayRunRef.current !== runId) return;
          autoplayTimerRef.current = setTimeout(() => {
            autoplayTimerRef.current = null;
            playAt(index + 1);
          }, AUTOPLAY_PAUSE_MS);
        },
      });
    };

    playAt(0);
  }, [audio, clearAutoplayTimer, playableEntries]);

  function handleThemeChange(nextTheme: PhrasebookTheme) {
    if (nextTheme === theme) return;
    if (autoplayActive) stopAutoplay();
    setTheme(nextTheme);
  }

  function handleToggleBookmark(entry: PhrasebookEntry) {
    if (savedIds.has(entry.id)) {
      deleteSavedWordMutation.mutate(entry.id);
      return;
    }
    playChime('tileTap');
    saveWordMutation.mutate(toSavedWordInput(entry));
  }

  function makeCardController(entry: PhrasebookEntry): ClipAudioController {
    const isCardLooping = loopingEntryId === entry.id;
    return {
      playingUrl: audio.playingUrl,
      playingRate: audio.playingRate,
      looping: isCardLooping,
      setLooping: (next) => {
        const resolved = typeof next === 'function' ? next(isCardLooping) : next;
        setLoopingEntryId(resolved ? entry.id : null);
        if (entry.audioUrl && audio.playingUrl === entry.audioUrl) {
          audio.setLooping(resolved);
        } else if (resolved) {
          audio.setLooping(false);
        }
      },
      toggle: (clipUrl?: string | null, options?: ToggleClipAudioOptions) => {
        if (autoplayActive) {
          autoplayRunRef.current += 1;
          clearAutoplayTimer();
          setAutoplayActive(false);
          setAutoplayEntryId(null);
        }
        audio.toggle(clipUrl, { ...options, loop: isCardLooping });
      },
      stop: () => {
        if (autoplayActive) stopAutoplay();
        else audio.stop();
      },
    };
  }

  const pose: YumiPose | undefined = audio.playingUrl || autoplayActive ? 'listen' : undefined;

  return (
    <section className="phrasebook-shell stack-large" aria-labelledby="phrasebook-title">
      <YumiArtHeader
        headingId="phrasebook-title"
        title={t('title')}
        detail={t('subtitle')}
        motif="journal"
        poseOverride={pose}
      />

      <div className="panel stack">
        <div className="phrasebook-toolbar">
          <div className="phrasebook-filters" role="group" aria-label={t('title')}>
            {THEME_FILTERS.map(({ id, labelKey }) => (
              <button
                key={id}
                type="button"
                className="phrasebook-filter"
                aria-pressed={theme === id}
                onClick={() => handleThemeChange(id)}
              >
                <span>{t(labelKey)}</span>
                <span className="phrasebook-filter-count">{counts[id]}</span>
              </button>
            ))}
          </div>

          <Button
            type="button"
            variant={autoplayActive ? 'danger' : 'primary'}
            disabled={!autoplayActive && playableEntries.length === 0}
            aria-pressed={autoplayActive}
            onClick={autoplayActive ? stopAutoplay : startAutoplay}
          >
            <VolumeIcon width={17} height={17} />
            <span>{autoplayActive ? t('autoplayStop') : t('autoplayStart')}</span>
          </Button>
        </div>
      </div>

      <ol className="phrasebook-list">
        {visibleEntries.map((entry) => {
          const isSaved = savedIds.has(entry.id);
          const isActive = autoplayEntryId === entry.id
            || (Boolean(entry.audioUrl) && audio.playingUrl === entry.audioUrl);
          const primaryMeaning = locale === 'en' && entry.en ? entry.en : entry.vi;
          const meaningLang = locale === 'en' && entry.en ? 'en' : 'vi';

          return (
            <li
              key={entry.id}
              ref={(node) => {
                cardRefs.current[entry.id] = node;
              }}
              className="phrasebook-card"
              data-active={isActive ? 'true' : undefined}
              aria-current={autoplayEntryId === entry.id ? 'step' : undefined}
            >
              <div className="phrasebook-card-head">
                <div className="phrasebook-copy">
                  <p className="phrasebook-bislama">
                    <GlossableText
                      text={entry.bi}
                      concepts={concepts}
                      index={glossIndex}
                      lang="bi"
                    />
                  </p>
                  <p className="phrasebook-meaning" lang={meaningLang}>{primaryMeaning}</p>
                </div>

                <div className="phrasebook-badges">
                  {entry.textOnly && (
                    <span className="phrasebook-text-badge">{t('textOnlyBadge')}</span>
                  )}
                  {theme === 'all' && (
                    <span className="chip">{t(CATEGORY_LABEL_KEY[entry.theme])}</span>
                  )}
                </div>
              </div>

              <div className="phrasebook-actions">
                <div className="phrasebook-action-group">
                  {entry.audioUrl && (
                    <ClipAudioControls
                      url={entry.audioUrl}
                      label={entry.bi}
                      allowLoop
                      compact
                      controller={makeCardController(entry)}
                    />
                  )}
                </div>

                <div className="phrasebook-action-group">
                  <button
                    type="button"
                    className="phrasebook-bookmark"
                    aria-pressed={isSaved}
                    disabled={saveWordMutation.isPending || deleteSavedWordMutation.isPending}
                    onClick={() => handleToggleBookmark(entry)}
                  >
                    {isSaved ? <CheckIcon width={16} height={16} /> : <BookmarkIcon width={16} height={16} />}
                    <span>{isSaved ? t('bookmarked') : t('bookmark')}</span>
                  </button>

                  <YumiChatLink
                    href={`/assistant?q=${encodeURIComponent(entry.bi)}`}
                    query={entry.bi}
                    mode="ask"
                    className="phrasebook-bookmark"
                  >
                    <ChatIcon width={16} height={16} />
                    <span>{t('askYumi')}</span>
                  </YumiChatLink>
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <footer className="small muted phrasebook-source stack">
        <p>{t('sourceCredit')}</p>
        <div className="line">
          <a className="text-link" href={peaceCorpsScript} target="_blank" rel="noopener noreferrer">
            {callT('scriptSource')}
          </a>
          <a className="text-link" href={peaceCorpsAudio} target="_blank" rel="noopener noreferrer">
            {callT('audioSource')}
          </a>
        </div>
      </footer>
    </section>
  );
}
