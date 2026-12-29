'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { TideMark } from '@/player/tide-mark';
import { ClipAudioControls } from '@/components/ui/clip-audio-controls';
import { CheckIcon, GaugeIcon, HeadphonesIcon, VolumeIcon } from '@/components/ui/icons';
import { ProgressBar } from '@/components/ui/progress-bar';
import { YumiArtHeader, type YumiPose } from '@/components/yumi/art';
import { playChime } from '@/features/audio/tactile-chimes';
import { useCurrentUser } from '@/features/auth/hooks';
import { recordDailyQuestProgress } from '@/features/learn/daily-quests';
import {
  advanceToneRound,
  buildToneQuizRound,
  createEmptyToneStats,
  readToneStats,
  recordToneAttempt,
  recordToneSessionCompleted,
  submitToneAnswer,
  subscribeToneStats,
  summarizeToneRound,
  TONE_BY_ID,
  TONE_IDS,
  toneStatsStorageKey,
  VIETNAMESE_TONES,
  writeToneStats,
  type ToneId,
  type ToneQuizMode,
  type ToneQuizRound,
  type ToneSpec,
  type ToneStats,
} from '@/features/play/tones';
import { useClipAudio, type PlaybackRate } from '@/features/speech/use-clip-audio';
import { emitYumiReaction } from '@/features/yumi/pet-events';
import { Link } from '@/i18n/navigation';

type ToneTab = 'explore' | 'quiz';

function ToneContourSvg({ tone, compact = false }: { tone: ToneSpec; compact?: boolean }) {
  return (
    <svg
      viewBox="0 0 120 64"
      className={compact ? 'tone-contour-svg is-compact' : 'tone-contour-svg'}
      aria-hidden="true"
    >
      <line x1="10" y1="14" x2="110" y2="14" className="tone-guide-line" />
      <line x1="10" y1="32" x2="110" y2="32" className="tone-guide-line is-mid" />
      <line x1="10" y1="50" x2="110" y2="50" className="tone-guide-line" />

      {/* The band below the pitch curve marks breathiness in huyền. */}
      {tone.breathyBandPath && (
        <path d={tone.breathyBandPath} className="tone-breathy-path" />
      )}

      <path d={tone.contourPath} className="tone-f0-path" data-phonation={tone.phonation} />

      {/* Mark the break in the voice. */}
      {tone.glottalMark?.kind === 'break' && (
        <g className="tone-glottal-break">
          <path
            d={`M ${tone.glottalMark.x - 5} ${tone.glottalMark.y + 3} L ${tone.glottalMark.x - 2} ${tone.glottalMark.y - 4} L ${tone.glottalMark.x + 2} ${tone.glottalMark.y + 4} L ${tone.glottalMark.x + 5} ${tone.glottalMark.y - 3}`}
          />
        </g>
      )}
      {tone.glottalMark?.kind === 'stop' && (
        <circle
          cx={tone.glottalMark.x}
          cy={tone.glottalMark.y}
          r="4.2"
          className="tone-glottal-stop"
        />
      )}
    </svg>
  );
}

function toneName(tone: ToneSpec, locale: 'vi' | 'en'): string {
  return locale === 'vi' ? tone.nameVi : tone.nameEn;
}

function toneShortName(tone: ToneSpec): string {
  return tone.nameVi.replace(/^Thanh\s+/i, '');
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function readToneStatsRaw(userId: string | null): string {
  if (typeof window === 'undefined' || !window.localStorage) return '';
  try {
    return window.localStorage.getItem(toneStatsStorageKey(userId)) ?? '';
  } catch {
    return '';
  }
}

export function ToneTrainer() {
  const t = useTranslations('tones');
  const locale = useLocale() === 'vi' ? 'vi' : 'en';
  const user = useCurrentUser().data;
  const userId = user?.id ?? null;

  const [tab, setTab] = useState<ToneTab>('explore');
  const [quizMode, setQuizMode] = useState<ToneQuizMode>('pairs');
  const rawStats = useSyncExternalStore(
    useCallback((listener) => subscribeToneStats(listener, userId), [userId]),
    useCallback(() => readToneStatsRaw(userId), [userId]),
    () => '',
  );
  const stats = useMemo(
    () => (rawStats ? readToneStats(userId) : createEmptyToneStats()),
    [rawStats, userId],
  );
  const [round, setRound] = useState<ToneQuizRound>(() =>
    buildToneQuizRound({ mode: 'pairs', length: 8, random: () => 0.37 }),
  );

  const audio = useClipAudio();
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const completeHeadingRef = useRef<HTMLHeadingElement>(null);

  const currentItem = tab === 'quiz' && !round.completed ? round.items[round.index] ?? null : null;
  const currentTone = currentItem ? TONE_BY_ID[currentItem.target] : null;
  const evaluation = round.lastEvaluation;

  const playTarget = useCallback((rate: PlaybackRate) => {
    if (!currentTone) return;
    audio.toggle(currentTone.url, { rate });
    emitYumiReaction('listen');
  }, [audio, currentTone]);

  const startQuiz = useCallback((mode: ToneQuizMode, currentStats: ToneStats = stats) => {
    audio.stop();
    setQuizMode(mode);
    setRound(buildToneQuizRound({ mode, length: 8, stats: currentStats }));
  }, [audio, stats]);

  const handleSelectTone = useCallback((selected: ToneId) => {
    if (!currentItem || evaluation) return;
    const nextRound = submitToneAnswer(round, selected);
    setRound(nextRound);

    const nextStats = recordToneAttempt(stats, currentItem.target, selected);
    writeToneStats(nextStats, userId);

    const isCorrect = currentItem.target === selected;
    playChime(isCorrect ? 'correct' : 'incorrect');
    emitYumiReaction(isCorrect ? 'celebrate' : 'encourage');
  }, [currentItem, evaluation, round, stats, userId]);

  const handleAdvance = useCallback(() => {
    audio.stop();
    const nextRound = advanceToneRound(round);
    setRound(nextRound);
    if (nextRound.completed) {
      const completedStats = recordToneSessionCompleted(stats);
      writeToneStats(completedStats, userId);
      try {
        recordDailyQuestProgress('speaking', userId);
      } catch {
        // Ignore quest storage errors in isolated environments.
      }
      playChime('questComplete');
      emitYumiReaction('celebrate');
    }
  }, [audio, round, stats, userId]);

  useEffect(() => {
    if (tab !== 'quiz') return;
    if (round.completed) completeHeadingRef.current?.focus({ preventScroll: true });
    else if (evaluation) nextButtonRef.current?.focus({ preventScroll: true });
  }, [tab, round.completed, evaluation]);

  useEffect(() => {
    if (tab !== 'quiz' || round.completed || !currentItem) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || isEditableTarget(event.target)) return;
      if (event.code === 'Space' || event.key === ' ') {
        event.preventDefault();
        playTarget(1);
      } else if (event.key.toLowerCase() === 's') {
        event.preventDefault();
        playTarget(0.75);
      } else if (event.key === 'Enter' && evaluation) {
        event.preventDefault();
        handleAdvance();
      } else if (!evaluation && /^[1-6]$/.test(event.key)) {
        const idx = Number(event.key) - 1;
        const choice = currentItem.options[idx];
        if (choice) {
          event.preventDefault();
          handleSelectTone(choice);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tab, round.completed, currentItem, evaluation, playTarget, handleAdvance, handleSelectTone]);

  function handleTabChange(nextTab: ToneTab) {
    audio.stop();
    setTab(nextTab);
    if (nextTab === 'quiz' && round.evaluations.length === 0) {
      setRound(buildToneQuizRound({ mode: quizMode, length: 8, stats }));
    }
  }

  function handleResetMatrix() {
    const empty = createEmptyToneStats();
    writeToneStats(empty, userId);
  }

  const pose: YumiPose | undefined = audio.playingUrl
    ? 'listen'
    : tab === 'quiz' && (round.completed || evaluation?.correct)
      ? 'proud'
      : tab === 'quiz' && evaluation && !evaluation.correct
        ? 'curious'
        : undefined;

  const summary = round.completed ? summarizeToneRound(round) : null;
  const correctSoFar = round.evaluations.filter((entry) => entry.correct).length;

  return (
    <section className="tones-shell stack-large" aria-labelledby="tones-title">
      <YumiArtHeader
        headingId="tones-title"
        title={t('title')}
        detail={t('subtitle')}
        motif="trail"
        poseOverride={pose}
        beat={round.evaluations.length || undefined}
      />

      <div className="tones-tabs" role="tablist" aria-label={t('title')}>
        <button
          type="button"
          role="tab"
          id="tones-tab-explore"
          aria-selected={tab === 'explore'}
          aria-controls="tones-panel-explore"
          onClick={() => handleTabChange('explore')}
        >
          {t('tabExplore')}
        </button>
        <button
          type="button"
          role="tab"
          id="tones-tab-quiz"
          aria-selected={tab === 'quiz'}
          aria-controls="tones-panel-quiz"
          onClick={() => handleTabChange('quiz')}
        >
          {t('tabQuiz')}
        </button>
      </div>

      {tab === 'explore' ? (
        <div
          id="tones-panel-explore"
          role="tabpanel"
          aria-labelledby="tones-tab-explore"
          className="tones-grid"
        >
          {VIETNAMESE_TONES.map((tone) => {
            const label = toneName(tone, locale);
            return (
              <article key={tone.id} className="panel tone-card stack">
                <div className="tone-card-head">
                  <span className="tone-mark-badge" aria-hidden="true">{tone.diacriticMark}</span>
                  <div className="tone-card-titles">
                    <h2 lang="vi">{tone.nameVi}</h2>
                    {locale === 'en' && <p className="small muted">{tone.nameEn}</p>}
                  </div>
                  <span className="chip mono-value" title="Chao tone contour">{tone.chaoContour}</span>
                </div>

                <div className="tone-contour-frame">
                  <ToneContourSvg tone={tone} />
                </div>

                <div className="line">
                  <span className="tone-cue-badge" data-phonation={tone.phonation}>
                    {t(tone.cueKey)}
                  </span>
                </div>

                <div className="tone-card-footer between">
                  <ClipAudioControls
                    url={tone.url}
                    label={label}
                    controller={audio}
                    compact
                    onPlay={() => emitYumiReaction('listen')}
                  />
                  <Link href="/play/shadowing" prefetch={false} className="tone-shadow-link small">
                    <HeadphonesIcon width={15} height={15} />
                    <span>{t('practiceShadowing')}</span>
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div
          id="tones-panel-quiz"
          role="tabpanel"
          aria-labelledby="tones-tab-quiz"
          className="stack-large"
        >
          <div className="panel stack-large">
            <div className="between">
              <div className="tones-mode-switch" role="group" aria-label={t('tabQuiz')}>
                <button
                  type="button"
                  aria-pressed={quizMode === 'pairs'}
                  onClick={() => startQuiz('pairs')}
                >
                  {t('modePairs')}
                </button>
                <button
                  type="button"
                  aria-pressed={quizMode === 'all'}
                  onClick={() => startQuiz('all')}
                >
                  {t('modeAll')}
                </button>
              </div>
              <span className="chip mono-value">
                {t('scoreLabel', { correct: correctSoFar, total: round.items.length })}
              </span>
            </div>

            {summary ? (
              <section className="stack-large" aria-labelledby="tones-complete-heading">
                <h2 id="tones-complete-heading" ref={completeHeadingRef} tabIndex={-1}>
                  {t('completeTitle')}
                </h2>
                <dl className="score-grid">
                  <div>
                    <dt>{t('tabQuiz')}</dt>
                    <dd>
                      <strong className="mono-value">
                        {t('scoreLabel', { correct: summary.correct, total: summary.total })}
                      </strong>
                    </dd>
                  </div>
                  <div>
                    <dt>%</dt>
                    <dd><strong className="mono-value">{Math.round(summary.accuracy * 100)}%</strong></dd>
                  </div>
                  <div>
                    <dt>{t('matrixTitle')}</dt>
                    <dd><strong className="mono-value">{stats.totalAttempts}</strong></dd>
                  </div>
                </dl>
                <div className="line">
                  <Button type="button" onClick={() => startQuiz(quizMode)}>{t('restart')}</Button>
                  <Button asChild variant="secondary">
                    <Link href="/play/shadowing" prefetch={false}>{t('practiceShadowing')}</Link>
                  </Button>
                </div>
              </section>
            ) : currentItem && currentTone && (
              <>
                <ProgressBar
                  value={round.index + (evaluation ? 1 : 0)}
                  max={round.items.length}
                  aria-label={t('scoreLabel', { correct: round.index + 1, total: round.items.length })}
                />

                <div className="tone-quiz-stage stack">
                  <p className="tone-quiz-prompt">{t('quizPrompt')}</p>
                  <div className="line">
                    <button
                      type="button"
                      className="tone-play-btn is-primary"
                      aria-pressed={audio.playingUrl === currentTone.url && audio.playingRate === 1}
                      onClick={() => playTarget(1)}
                    >
                      <VolumeIcon width={19} height={19} />
                      <span>{t('playTone')}</span>
                    </button>
                    <button
                      type="button"
                      className="tone-play-btn is-slow"
                      aria-pressed={audio.playingUrl === currentTone.url && audio.playingRate === 0.75}
                      onClick={() => playTarget(0.75)}
                    >
                      <GaugeIcon width={19} height={19} />
                      <span>{t('playSlow')}</span>
                    </button>
                  </div>
                </div>

                <div className={currentItem.options.length === 2 ? 'tone-choices is-pair' : 'tone-choices is-all'}>
                  {currentItem.options.map((toneId, idx) => {
                    const optionTone = TONE_BY_ID[toneId];
                    const isAnswer = toneId === currentItem.target;
                    const isPicked = evaluation?.selected === toneId;
                    const state = evaluation
                      ? isAnswer
                        ? 'correct'
                        : isPicked
                          ? 'incorrect'
                          : undefined
                      : undefined;

                    return (
                      <button
                        key={toneId}
                        type="button"
                        className="choice tone-choice"
                        disabled={Boolean(evaluation)}
                        data-state={state}
                        onClick={() => handleSelectTone(toneId)}
                      >
                        <span className="choice-key mono-value" aria-hidden="true">{idx + 1}</span>
                        <span className="tone-choice-mark" aria-hidden="true">{optionTone.diacriticMark}</span>
                        <span className="tone-choice-label">
                          <strong lang="vi">{optionTone.nameVi}</strong>
                          {locale === 'en' && <span className="small muted">{optionTone.nameEn}</span>}
                        </span>
                        {evaluation && isAnswer && <CheckIcon width={18} height={18} aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>

                <div aria-live="polite">
                  {evaluation && (
                    <div
                      className="feedback stack"
                      data-verdict={evaluation.correct ? 'correct' : 'incorrect'}
                    >
                      <p className="feedback-title">
                        <TideMark verdict={evaluation.correct ? 'correct' : 'incorrect'} />
                        <strong>
                          {evaluation.correct
                            ? t('correct')
                            : t('wrongAnswer', { tone: toneName(currentTone, locale) })}
                        </strong>
                      </p>
                      {!evaluation.correct && <p className="small">{t('tryAgain')}</p>}

                      <div className="tone-feedback-detail">
                        <div className="tone-contour-mini">
                          <ToneContourSvg tone={currentTone} compact />
                        </div>
                        <div className="stack">
                          <span className="tone-cue-badge" data-phonation={currentTone.phonation}>
                            {t(currentTone.cueKey)}
                          </span>
                          {!evaluation.correct && (
                            <div className="line">
                              <ClipAudioControls
                                url={currentTone.url}
                                label={toneShortName(currentTone)}
                                controller={audio}
                                compact
                              />
                              <ClipAudioControls
                                url={TONE_BY_ID[evaluation.selected].url}
                                label={toneShortName(TONE_BY_ID[evaluation.selected])}
                                controller={audio}
                                compact
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {evaluation && (
                  <div>
                    <Button ref={nextButtonRef} type="button" onClick={handleAdvance}>
                      {t('next')}
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>

          <section className="panel stack" aria-labelledby="tone-matrix-heading">
            <div className="between">
              <div className="stack">
                <h2 id="tone-matrix-heading">{t('matrixTitle')}</h2>
                <p className="small muted">{t('matrixSubtitle')}</p>
              </div>
              {stats.totalAttempts > 0 && (
                <Button type="button" variant="plain" onClick={handleResetMatrix}>
                  {t('resetMatrix')}
                </Button>
              )}
            </div>

            {stats.totalAttempts === 0 ? (
              <p className="small muted">{t('matrixEmpty')}</p>
            ) : (
              <div className="scroll-table">
                <table className="tone-matrix-table">
                  <thead>
                    <tr>
                      <th scope="col" aria-label="Target / Picked">↓ / →</th>
                      {TONE_IDS.map((colId) => (
                        <th key={colId} scope="col" lang="vi">{toneShortName(TONE_BY_ID[colId])}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {TONE_IDS.map((rowId) => (
                      <tr key={rowId}>
                        <th scope="row" lang="vi">{toneShortName(TONE_BY_ID[rowId])}</th>
                        {TONE_IDS.map((colId) => {
                          const count = stats.matrix[rowId][colId];
                          const cellKind = count === 0 ? 'empty' : rowId === colId ? 'hit' : 'miss';
                          return (
                            <td key={colId} className="mono-value" data-cell={cellKind}>
                              {count > 0 ? count : '·'}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      <footer className="panel tones-transparency stack">
        <p className="small muted">{t('transparencyNote')}</p>
        <div className="line">
          <Button asChild variant="secondary">
            <Link href="/contribute" prefetch={false}>{t('contributeLink')}</Link>
          </Button>
          <a
            className="text-link small"
            href={TONE_BY_ID.ngang.licenseUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            CC BY-SA 3.0
          </a>
        </div>
      </footer>
    </section>
  );
}
