'use client';

import { useLocale, useTranslations } from 'next-intl';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { GlossableText } from '@/components/study/glossable-text';
import { Button } from '@/components/ui/button';
import { GaugeIcon, VolumeIcon } from '@/components/ui/icons';
import { TideMark } from '@/player/tide-mark';
import { ProgressBar } from '@/components/ui/progress-bar';
import { YumiArtHeader, type YumiPose } from '@/components/yumi/art';
import { playChime } from '@/features/audio/tactile-chimes';
import { useCurrentUser } from '@/features/auth/hooks';
import {
  advanceDictationRound,
  buildDictationDeck,
  recordDictationReplay,
  revealDictationHint,
  setDictationMode,
  startDictationRound,
  submitDictationAnswer,
  summarizeDictationRound,
  type DictationInputMode,
  type DictationRound,
} from '@/features/play/dictation';
import { useClipAudio, type PlaybackRate } from '@/features/speech/use-clip-audio';
import { buildGlossIndex, segmentGlossableText } from '@/features/study/gloss-index';
import { useMyWords, type Concept } from '@/features/study/hooks';
import { emitYumiReaction } from '@/features/yumi/pet-events';

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT'
    || tag === 'TEXTAREA'
    || tag === 'SELECT'
    || target.isContentEditable
  );
}

export function DictationGame() {
  const t = useTranslations('dictation');
  const cloze = useTranslations('cloze');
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

  const [preferredMode, setPreferredMode] = useState<DictationInputMode>('type');
  const [round, setRound] = useState<DictationRound>(() =>
    startDictationRound(buildDictationDeck({ shuffleFn: (entries) => [...entries] }), 'type'),
  );
  const [typed, setTyped] = useState('');
  const [selectedBankIndices, setSelectedBankIndices] = useState<number[]>([]);

  const glossIndex = useMemo(
    () => buildGlossIndex({ concepts, lang: 'bi' }),
    [concepts],
  );

  const inputRef = useRef<HTMLInputElement>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const summaryHeadingRef = useRef<HTMLHeadingElement>(null);

  const audio = useClipAudio();

  const current = !round.completed ? round.items[round.index] ?? null : null;
  const evaluation = round.lastEvaluation;
  const completed = round.completed;
  const hasGlossTokens = useMemo(
    () => (current ? segmentGlossableText(current.text, glossIndex).some((segment) => segment.kind === 'gloss') : false),
    [current, glossIndex],
  );

  const currentAnswerText = round.mode === 'bank' && current
    ? selectedBankIndices.map((idx) => current.bankTokens[idx] ?? '').filter(Boolean).join(' ')
    : typed;

  const playCurrentClip = useCallback((rate: PlaybackRate) => {
    if (!current) return;
    const isAlreadyPlayingAtRate = audio.playingUrl === current.audioUrl && audio.playingRate === rate;
    audio.toggle(current.audioUrl, { rate });
    if (!isAlreadyPlayingAtRate) {
      setRound((prev) => recordDictationReplay(prev, rate));
      emitYumiReaction('listen');
    }
  }, [audio, current]);

  const handleRevealHint = useCallback(() => {
    setRound((prev) => revealDictationHint(prev));
  }, []);

  const handleNext = useCallback(() => {
    audio.stop();
    setSelectedBankIndices([]);
    setTyped('');
    setRound((prev) => {
      const next = advanceDictationRound(prev);
      if (next.completed) {
        playChime('questComplete');
        emitYumiReaction('celebrate');
      }
      return next;
    });
  }, [audio]);

  useEffect(() => {
    if (completed) summaryHeadingRef.current?.focus({ preventScroll: true });
    else if (evaluation) nextButtonRef.current?.focus({ preventScroll: true });
    else if (current && round.mode === 'type') inputRef.current?.focus({ preventScroll: true });
  }, [completed, evaluation, current, round.mode]);

  useEffect(() => {
    if (completed || !current) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey) return;
      const editable = isEditableTarget(event.target);

      // Alt+Space / Alt+S / Alt+H work even while typing in the input box.
      if (event.altKey) {
        if (event.code === 'Space') {
          event.preventDefault();
          playCurrentClip(1);
        } else if (event.key.toLowerCase() === 's') {
          event.preventDefault();
          playCurrentClip(0.75);
        } else if (event.key.toLowerCase() === 'h' && !evaluation) {
          event.preventDefault();
          handleRevealHint();
        }
        return;
      }

      if (editable) return;

      if (event.code === 'Space' || event.key === ' ') {
        event.preventDefault();
        playCurrentClip(1);
      } else if (event.key.toLowerCase() === 's') {
        event.preventDefault();
        playCurrentClip(0.75);
      } else if (event.key.toLowerCase() === 'h' && !evaluation) {
        event.preventDefault();
        handleRevealHint();
      } else if (event.key === 'Enter' && evaluation) {
        event.preventDefault();
        handleNext();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [completed, current, evaluation, handleNext, handleRevealHint, playCurrentClip]);

  function startNewRound(nextMode: DictationInputMode = preferredMode) {
    audio.stop();
    const deck = buildDictationDeck({ concepts });
    setRound(startDictationRound(deck, nextMode));
    setTyped('');
    setSelectedBankIndices([]);
  }

  function handleModeChange(mode: DictationInputMode) {
    setPreferredMode(mode);
    setRound((prev) => setDictationMode(prev, mode));
  }

  function handleCheck(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!current || evaluation || !currentAnswerText.trim()) return;
    const next = submitDictationAnswer(round, currentAnswerText);
    setRound(next);
    if (next.lastEvaluation) {
      const verdict = next.lastEvaluation.grade.verdict;
      playChime(verdict === 'correct' ? 'correct' : verdict === 'almost' ? 'almost' : 'incorrect');
      emitYumiReaction(next.lastEvaluation.passed ? 'celebrate' : 'encourage');
    }
  }

  function pickBankTile(tileIndex: number) {
    if (evaluation || selectedBankIndices.includes(tileIndex)) return;
    playChime('tileTap');
    setSelectedBankIndices((prev) => [...prev, tileIndex]);
  }

  function removeBankTile(position: number) {
    if (evaluation) return;
    playChime('tileTap');
    setSelectedBankIndices((prev) => prev.filter((_, idx) => idx !== position));
  }

  const pose: YumiPose | undefined = audio.playingUrl
    ? 'listen'
    : completed || evaluation?.passed
      ? 'proud'
      : evaluation && !evaluation.passed
        ? 'curious'
        : undefined;

  const summary = completed ? summarizeDictationRound(round) : null;
  const isPlayingNormal = Boolean(current && audio.playingUrl === current.audioUrl && audio.playingRate === 1);
  const isPlayingSlow = Boolean(current && audio.playingUrl === current.audioUrl && audio.playingRate === 0.75);

  return (
    <section className="dictation-shell stack-large" aria-labelledby="dictation-title">
      <YumiArtHeader
        headingId="dictation-title"
        title={t('title')}
        detail={t('subtitle')}
        motif="journal"
        poseOverride={pose}
        beat={round.evaluations.length || undefined}
      />

      {summary ? (
        <section className="panel stack-large" aria-labelledby="dictation-complete-heading">
          <h2 id="dictation-complete-heading" ref={summaryHeadingRef} tabIndex={-1}>
            {t('completeTitle')}
          </h2>

          <dl className="score-grid">
            <div>
              <dt>{t('accuracy')}</dt>
              <dd><strong className="mono-value">{Math.round(summary.accuracy * 100)}%</strong></dd>
            </div>
            <div>
              <dt>{t('correct')}</dt>
              <dd><strong className="mono-value">{summary.passed}/{summary.total}</strong></dd>
            </div>
            <div>
              <dt>{t('replay')}</dt>
              <dd><strong className="mono-value">{summary.totalReplays}</strong></dd>
            </div>
          </dl>

          <div>
            <Button type="button" onClick={() => startNewRound()}>{t('restart')}</Button>
          </div>

          <p className="small muted">{t('localNote')}</p>

          {summary.attributions.length > 0 && (
            <footer className="dictation-source-footer small muted stack">
              <p>{t('sourceNote')}</p>
              <div className="line">
                {summary.attributions.map((attr) => (
                  <span key={`${attr.kind}:${attr.label}`} className="line">
                    {attr.sourceUrl && (
                      <a className="text-link" href={attr.sourceUrl} target="_blank" rel="noopener noreferrer">
                        {cloze('sourceLink')}
                      </a>
                    )}
                    {attr.audioSourceUrl && (
                      <a className="text-link" href={attr.audioSourceUrl} target="_blank" rel="noopener noreferrer">
                        {attr.label}
                      </a>
                    )}
                  </span>
                ))}
              </div>
            </footer>
          )}
        </section>
      ) : !current ? (
        <p className="panel muted">{t('empty')}</p>
      ) : (
        <div className="panel stack-large">
          <div className="between">
            <div className="dictation-mode-switch" role="group" aria-label={t('title')}>
              <button
                type="button"
                aria-pressed={round.mode === 'type'}
                disabled={Boolean(evaluation)}
                onClick={() => handleModeChange('type')}
              >
                {t('modeType')}
              </button>
              <button
                type="button"
                aria-pressed={round.mode === 'bank'}
                disabled={Boolean(evaluation)}
                onClick={() => handleModeChange('bank')}
              >
                {t('modeBank')}
              </button>
            </div>
            <Button type="button" variant="plain" onClick={() => startNewRound()}>
              {t('restart')}
            </Button>
          </div>

          <div className="dictation-progress">
            <span className="small muted mono-value">
              {t('progress', { current: round.index + 1, total: round.items.length })}
            </span>
            <ProgressBar
              value={round.index + (evaluation ? 1 : 0)}
              max={round.items.length}
              aria-label={t('progress', { current: round.index + 1, total: round.items.length })}
            />
          </div>

          <div className="dictation-audio-stage">
            <div className="dictation-audio-actions">
              <button
                type="button"
                className="dictation-play-btn is-primary"
                aria-pressed={isPlayingNormal}
                onClick={() => playCurrentClip(1)}
              >
                <VolumeIcon width={20} height={20} />
                <span>{t('replay')}</span>
                <kbd className="dictation-kbd" aria-hidden="true">Space</kbd>
              </button>

              <button
                type="button"
                className="dictation-play-btn is-slow"
                aria-pressed={isPlayingSlow}
                onClick={() => playCurrentClip(0.75)}
              >
                <GaugeIcon width={20} height={20} />
                <span>{t('slowReplay')}</span>
                <kbd className="dictation-kbd" aria-hidden="true">S</kbd>
              </button>
            </div>

            <div className="dictation-stage-meta between">
              <span className="small muted mono-value">
                {t('replaysCount', { count: round.replays })}
              </span>

              {!evaluation && round.hintLevel < 2 && (
                <button
                  type="button"
                  className="dictation-hint-btn"
                  onClick={handleRevealHint}
                >
                  <span>{t('hint')} ({round.hintLevel}/2)</span>
                  <kbd className="dictation-kbd" aria-hidden="true">H</kbd>
                </button>
              )}
            </div>

            <div aria-live="polite">
              {!evaluation && round.hintLevel > 0 && (
                <div className="dictation-hint-box stack">
                  <p className="small">
                    <strong>{t('hintWords', { count: current.wordCount })}</strong>
                  </p>
                  {round.hintLevel >= 2 && (
                    <p className="dictation-mask" lang={current.lang}>
                      <span className="small muted">{t('hintLetters')}: </span>
                      <code>{current.initialMask}</code>
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {!evaluation && (
            round.mode === 'type' ? (
              <form className="stack" onSubmit={handleCheck}>
                <label className="field">
                  <span>{t('answerLabel')}</span>
                  <input
                    ref={inputRef}
                    className="control"
                    lang={current.lang}
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    value={typed}
                    onChange={(event) => setTyped(event.currentTarget.value)}
                  />
                </label>
                <div>
                  <Button type="submit" disabled={!typed.trim()}>
                    {t('check')}
                  </Button>
                </div>
              </form>
            ) : (
              <div className="stack">
                <div className="dictation-bank-tray" aria-label={t('answerLabel')}>
                  {selectedBankIndices.length === 0 ? (
                    <span className="small muted">{t('answerLabel')}</span>
                  ) : (
                    selectedBankIndices.map((tileIdx, position) => (
                      <button
                        key={`${tileIdx}-${position}`}
                        type="button"
                        className="dictation-tile is-selected"
                        lang={current.lang}
                        onClick={() => removeBankTile(position)}
                      >
                        {current.bankTokens[tileIdx]}
                      </button>
                    ))
                  )}
                </div>

                <div className="dictation-bank-pool">
                  {current.bankTokens.map((token, tileIdx) => {
                    const used = selectedBankIndices.includes(tileIdx);
                    return (
                      <button
                        key={`${token}-${tileIdx}`}
                        type="button"
                        className="dictation-tile"
                        lang={current.lang}
                        disabled={used}
                        aria-hidden={used ? 'true' : undefined}
                        onClick={() => pickBankTile(tileIdx)}
                      >
                        {token}
                      </button>
                    );
                  })}
                </div>

                <div>
                  <Button
                    type="button"
                    disabled={selectedBankIndices.length === 0}
                    onClick={() => handleCheck()}
                  >
                    {t('check')}
                  </Button>
                </div>
              </div>
            )
          )}

          <div aria-live="polite">
            {evaluation && (
              <div className="feedback stack" data-verdict={evaluation.grade.verdict}>
                <p className="feedback-title">
                  <TideMark verdict={evaluation.grade.verdict} />
                  <strong>
                    {evaluation.grade.verdict === 'correct'
                      ? t('correct')
                      : evaluation.grade.verdict === 'almost'
                        ? t('almost')
                        : t('incorrect', { answer: current.text })}
                  </strong>
                </p>

                {evaluation.grade.verdict !== 'correct' && evaluation.grade.diff.length > 0 && (
                  <p className="dictation-diff" lang={current.lang}>
                    {evaluation.grade.diff.map((segment, idx) => (
                      segment.kind === 'ins'
                        ? <ins key={idx}>{segment.text}</ins>
                        : segment.kind === 'del'
                          ? <del key={idx}>{segment.text}</del>
                          : <span key={idx}>{segment.text}</span>
                    ))}
                  </p>
                )}

                <div className="dictation-reveal stack">
                  <p className="dictation-reveal-sentence">
                    <GlossableText text={current.text} index={glossIndex} lang={current.lang} />
                  </p>
                  <p className="small muted">{current.meaning[locale]}</p>
                  {hasGlossTokens && <p className="small muted">{t('glossPrompt')}</p>}
                </div>
              </div>
            )}
          </div>

          {evaluation && (
            <div>
              <Button ref={nextButtonRef} type="button" onClick={handleNext}>
                {round.index === round.items.length - 1 ? t('finish') : t('next')}
              </Button>
            </div>
          )}

          <p className="small muted dictation-source-note">{t('sourceNote')}</p>
        </div>
      )}
    </section>
  );
}
