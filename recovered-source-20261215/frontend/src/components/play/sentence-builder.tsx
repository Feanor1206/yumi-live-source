'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GlossableText } from '@/components/study/glossable-text';
import { Button } from '@/components/ui/button';
import { TideMark } from '@/player/tide-mark';
import { ClipAudioControls } from '@/components/ui/clip-audio-controls';
import { ProgressBar } from '@/components/ui/progress-bar';
import { YumiArtHeader, type YumiPose } from '@/components/yumi/art';
import { playChime } from '@/features/audio/tactile-chimes';
import { useCurrentUser } from '@/features/auth/hooks';
import { recordDailyQuestProgress } from '@/features/learn/daily-quests';
import {
  advanceBuilderRound,
  buildBuilderDeck,
  clearBuilderTiles,
  removeBuilderTile,
  selectBuilderTile,
  startBuilderRound,
  submitBuilderAnswer,
  summarizeBuilderRound,
  undoBuilderTile,
  type BuilderGrammarTag,
  type BuilderRound,
} from '@/features/play/builder';
import { useClipAudio } from '@/features/speech/use-clip-audio';
import { buildGlossIndex } from '@/features/study/gloss-index';
import { useMyWords, type Concept } from '@/features/study/hooks';
import { emitYumiReaction } from '@/features/yumi/pet-events';
import { Link } from '@/i18n/navigation';

const deterministicShuffle = <T,>(entries: readonly T[]): T[] => [...entries];

const GRAMMAR_ANCHOR_BY_TAG: Record<BuilderGrammarTag, string | null> = {
  blong: 'blong',
  long: 'long',
  bae: 'bae',
  'predicate-i': 'predicate-i',
  'stap-em': 'transitive-stap',
  tumas: 'tumas-orthography',
  compounds: 'compounds-head-modifier',
  svo: null,
};

function grammarHrefForTag(tag: BuilderGrammarTag): string {
  const anchor = GRAMMAR_ANCHOR_BY_TAG[tag];
  return anchor ? `/grammar#${anchor}` : '/grammar';
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export function SentenceBuilder() {
  const t = useTranslations('builder');
  const clozeT = useTranslations('cloze');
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

  const glossIndex = useMemo(() => buildGlossIndex({ concepts, lang: 'bi' }), [concepts]);
  const audio = useClipAudio();

  const [round, setRound] = useState<BuilderRound>(() =>
    startBuilderRound(buildBuilderDeck({ locale, shuffleFn: deterministicShuffle })),
  );

  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const summaryHeadingRef = useRef<HTMLHeadingElement>(null);

  const current = !round.completed ? round.items[round.index] ?? null : null;
  const evaluation = round.lastEvaluation;
  const summary = round.completed ? summarizeBuilderRound(round) : null;

  const handleSelectTile = useCallback((tileId: string) => {
    setRound((prev) => {
      const next = selectBuilderTile(prev, tileId);
      if (next !== prev) playChime('tileTap');
      return next;
    });
  }, []);

  const handleRemoveTile = useCallback((tileId: string) => {
    setRound((prev) => {
      const next = removeBuilderTile(prev, tileId);
      if (next !== prev) playChime('tileTap');
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setRound((prev) => {
      const next = undoBuilderTile(prev);
      if (next !== prev) playChime('tileTap');
      return next;
    });
  }, []);

  const handleClear = useCallback(() => {
    setRound((prev) => {
      const next = clearBuilderTiles(prev);
      if (next !== prev) playChime('tileTap');
      return next;
    });
  }, []);

  const handleCheck = useCallback(() => {
    setRound((prev) => {
      const next = submitBuilderAnswer(prev);
      if (next.lastEvaluation && next !== prev) {
        playChime(next.lastEvaluation.passed ? 'correct' : 'incorrect');
        emitYumiReaction(next.lastEvaluation.passed ? 'celebrate' : 'encourage');
      }
      return next;
    });
  }, []);

  const handleAdvance = useCallback(() => {
    audio.stop();
    setRound((prev) => {
      const next = advanceBuilderRound(prev);
      if (next.completed && !prev.completed) {
        recordDailyQuestProgress('recall', user?.id);
        emitYumiReaction('celebrate');
      }
      return next;
    });
  }, [audio, user?.id]);

  const handleRestart = useCallback(() => {
    audio.stop();
    const deck = buildBuilderDeck({ concepts, locale });
    setRound(startBuilderRound(deck));
  }, [audio, concepts, locale]);

  useEffect(() => {
    if (round.completed) summaryHeadingRef.current?.focus({ preventScroll: true });
    else if (evaluation) nextButtonRef.current?.focus({ preventScroll: true });
  }, [round.completed, evaluation]);

  useEffect(() => {
    if (!current || round.completed) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isEditableElement(event.target)) return;

      if (!evaluation && /^[1-9]$/.test(event.key)) {
        const idx = Number(event.key) - 1;
        const tile = current.tiles[idx];
        if (tile && !round.selectedTileIds.includes(tile.id)) {
          event.preventDefault();
          handleSelectTile(tile.id);
        }
        return;
      }

      if (!evaluation && event.key === 'Backspace' && round.selectedTileIds.length > 0) {
        event.preventDefault();
        handleUndo();
        return;
      }

      if (!evaluation && event.key === 'Escape' && round.selectedTileIds.length > 0) {
        event.preventDefault();
        handleClear();
        return;
      }

      if (
        !evaluation
        && event.key === 'Enter'
        && round.selectedTileIds.length > 0
        && !(event.target instanceof HTMLButtonElement)
        && !(event.target instanceof HTMLAnchorElement)
      ) {
        event.preventDefault();
        handleCheck();
        return;
      }

      if (
        current.audioUrl
        && !(event.target instanceof HTMLButtonElement)
        && !(event.target instanceof HTMLAnchorElement)
      ) {
        if (event.key === ' ') {
          event.preventDefault();
          audio.toggle(current.audioUrl, { rate: 1 });
        } else if (event.key.toLowerCase() === 's') {
          event.preventDefault();
          audio.toggle(current.audioUrl, { rate: 0.75 });
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [audio, current, evaluation, round.completed, round.selectedTileIds, handleSelectTile, handleUndo, handleClear, handleCheck]);

  const pose: YumiPose | undefined = audio.playingUrl
    ? 'listen'
    : round.completed || evaluation?.passed
      ? 'proud'
      : evaluation && !evaluation.passed
        ? 'curious'
        : undefined;

  const progressValue = round.index + (evaluation ? 1 : 0);

  return (
    <section className="builder-shell stack-large" aria-labelledby="builder-title">
      <YumiArtHeader
        headingId="builder-title"
        title={t('title')}
        detail={t('subtitle')}
        motif="cards"
        poseOverride={pose}
        beat={round.evaluations.length || undefined}
      />

      {summary ? (
        <section className="panel stack-large">
          <h2 ref={summaryHeadingRef} tabIndex={-1}>{t('completeTitle')}</h2>
          <p className="mono-value">{t('scoreSummary', { correct: summary.correct, total: summary.total })}</p>
          <div className="line">
            <Button type="button" onClick={handleRestart}>{t('restart')}</Button>
            <Button asChild variant="secondary">
              <Link href="/grammar" prefetch={false}>{t('openGrammar')}</Link>
            </Button>
          </div>
          <p className="small muted">{t('localNote')}</p>
          {summary.attributions.length > 0 && (
            <footer className="small muted builder-source-footer stack">
              <p><strong>{t('sourceLabel')}</strong></p>
              <ul className="divide">
                {summary.attributions.map((attr) => (
                  <li key={`${attr.kind}:${attr.sourceUrl ?? attr.label}`} className="between">
                    <span>{attr.label}</span>
                    <div className="line">
                      {attr.sourceUrl && (
                        <a className="text-link" href={attr.sourceUrl} target="_blank" rel="noopener noreferrer">
                          {clozeT('sourceLink')}
                        </a>
                      )}
                      {attr.licenseUrl && (
                        <a className="text-link" href={attr.licenseUrl} target="_blank" rel="noopener noreferrer">
                          {attr.license}
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </footer>
          )}
        </section>
      ) : !current ? (
        <p className="panel muted">{t('empty')}</p>
      ) : (
        <div className="panel stack-large">
          <div className="between">
            <span className="chip">{current.attribution.label}</span>
            <Button type="button" variant="plain" onClick={handleRestart}>{t('restart')}</Button>
          </div>

          <div className="builder-progress">
            <span className="small muted mono-value">
              {t('progress', { current: round.index + 1, total: round.items.length })}
            </span>
            <ProgressBar
              value={progressValue}
              max={round.items.length}
              aria-label={t('progress', { current: round.index + 1, total: round.items.length })}
            />
          </div>

          <div className="builder-prompt-card">
            <p className="small muted">{t('promptLabel')}</p>
            <p className="builder-prompt-meaning" lang={locale === 'en' && current.cueEn ? 'en' : 'vi'}>
              {current.cue}
            </p>
            {current.audioUrl && (
              <ClipAudioControls url={current.audioUrl} label={current.cue} compact controller={audio} />
            )}
          </div>

          <div className="stack">
            <div
              role="group"
              aria-label={t('answerAreaLabel')}
              aria-live="polite"
              className="builder-tray"
              data-filled={round.selectedTileIds.length > 0 ? 'true' : undefined}
              data-state={evaluation ? (evaluation.passed ? 'correct' : 'incorrect') : undefined}
            >
              {round.selectedTileIds.length === 0 ? (
                <span className="small muted">{t('answerAreaLabel')}</span>
              ) : (
                round.selectedTileIds.map((tileId) => {
                  const tile = current.tiles.find((entry) => entry.id === tileId);
                  if (!tile) return null;
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      className="builder-tile builder-tile--placed"
                      disabled={Boolean(evaluation)}
                      onClick={() => handleRemoveTile(tile.id)}
                    >
                      <span lang="bi">{tile.text}</span>
                    </button>
                  );
                })
              )}
            </div>

            <div role="group" aria-label={t('bankLabel')} className="builder-bank">
              {current.tiles.map((tile, index) => {
                const used = round.selectedTileIds.includes(tile.id);
                return (
                  <button
                    key={tile.id}
                    type="button"
                    className={used ? 'builder-tile builder-tile--used' : 'builder-tile'}
                    disabled={Boolean(evaluation) || used}
                    aria-hidden={used || undefined}
                    tabIndex={used ? -1 : undefined}
                    onClick={() => handleSelectTile(tile.id)}
                  >
                    {index < 9 && <span className="builder-keycap" aria-hidden="true">{index + 1}</span>}
                    <span lang="bi">{tile.text}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {!evaluation && (
            <div className="builder-controls">
              <div className="line">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={round.selectedTileIds.length === 0}
                  onClick={handleUndo}
                >
                  {t('undo')}
                </Button>
                <Button
                  type="button"
                  variant="plain"
                  disabled={round.selectedTileIds.length === 0}
                  onClick={handleClear}
                >
                  {t('clear')}
                </Button>
              </div>
              <Button
                type="button"
                disabled={round.selectedTileIds.length === 0}
                onClick={handleCheck}
              >
                {t('check')}
              </Button>
            </div>
          )}

          <div aria-live="polite">
            {evaluation && (
              <div className="feedback stack" data-verdict={evaluation.grade.verdict}>
                <p className="feedback-title">
                  <TideMark verdict={evaluation.grade.verdict} />
                  <strong>
                    {evaluation.passed
                      ? t('correct')
                      : t('incorrect', { answer: current.fullSentence })}
                  </strong>
                </p>

                <p className="small">
                  <GlossableText
                    text={current.fullSentence}
                    concepts={concepts}
                    index={glossIndex}
                    lang="bi"
                  />
                </p>

                {evaluation.isWordOrderSwap && (
                  <div className="builder-swap-callout">
                    <p className="builder-swap-title small">{t('wordOrderHint')}</p>
                    <p className="small">{current.grammarHint[locale]}</p>
                    <div>
                      <Link
                        className="text-link small"
                        href={grammarHrefForTag(current.grammarTag)}
                        prefetch={false}
                      >
                        {t('openGrammar')}
                      </Link>
                    </div>
                  </div>
                )}

                {!evaluation.passed && !evaluation.isWordOrderSwap && (
                  <div className="stack">
                    <p className="small muted">{current.grammarHint[locale]}</p>
                    <div>
                      <Link
                        className="text-link small"
                        href={grammarHrefForTag(current.grammarTag)}
                        prefetch={false}
                      >
                        {t('openGrammar')}
                      </Link>
                    </div>
                  </div>
                )}

                <div className="line small muted">
                  <span>{t('sourceLabel')}: {current.attribution.label}</span>
                  {current.attribution.sourceUrl && (
                    <a className="text-link" href={current.attribution.sourceUrl} target="_blank" rel="noopener noreferrer">
                      {clozeT('sourceLink')}
                    </a>
                  )}
                  {current.attribution.licenseUrl && (
                    <a className="text-link" href={current.attribution.licenseUrl} target="_blank" rel="noopener noreferrer">
                      {current.attribution.license}
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>

          {evaluation && (
            <div>
              <Button ref={nextButtonRef} type="button" onClick={handleAdvance}>
                {round.index === round.items.length - 1 ? t('finish') : t('next')}
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
