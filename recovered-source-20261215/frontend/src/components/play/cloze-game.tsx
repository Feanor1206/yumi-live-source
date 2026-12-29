'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { TideMark } from '@/player/tide-mark';
import { CheckIcon, VolumeIcon } from '@/components/ui/icons';
import { YumiArtHeader, type YumiPose } from '@/components/yumi/art';
import { useCurrentUser } from '@/features/auth/hooks';
import {
  advanceClozeRound,
  buildClozeDeck,
  setClozeMode,
  startClozeRound,
  submitClozeAnswer,
  summarizeClozeRound,
  type ClozeInputMode,
  type ClozeRound,
} from '@/features/play/cloze';
import { useClipAudio } from '@/features/speech/use-clip-audio';
import { useMyWords, type Concept } from '@/features/study/hooks';
import { emitYumiReaction } from '@/features/yumi/pet-events';
import { attributionTitleKey, ClozeSetupView, ClozeSummaryView } from './cloze-views';

export function ClozeGame() {
  const t = useTranslations('cloze');
  const player = useTranslations('player');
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

  const [preferredMode, setPreferredMode] = useState<ClozeInputMode>('choice');
  const [round, setRound] = useState<ClozeRound | null>(null);
  const [typed, setTyped] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const firstChoiceRef = useRef<HTMLButtonElement>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const { playingUrl, toggle, stop } = useClipAudio();

  const current = round && !round.completed ? round.items[round.index] : null;
  const evaluation = round?.lastEvaluation ?? null;
  const completed = Boolean(round?.completed);
  const mode = round?.mode ?? null;

  useEffect(() => {
    if (completed) headingRef.current?.focus({ preventScroll: true });
    else if (evaluation) nextButtonRef.current?.focus({ preventScroll: true });
    else if (current && mode === 'type') inputRef.current?.focus({ preventScroll: true });
    else if (current && mode === 'choice') firstChoiceRef.current?.focus({ preventScroll: true });
  }, [completed, evaluation, current, mode]);

  function startRound() {
    stop();
    const deck = buildClozeDeck({ concepts, locale });
    setRound(startClozeRound(deck, preferredMode));
    setTyped('');
  }

  function switchMode(mode: ClozeInputMode) {
    setPreferredMode(mode);
    setRound((currentRound) => (currentRound && !currentRound.lastEvaluation ? setClozeMode(currentRound, mode) : currentRound));
  }

  function submitTyped(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!round || evaluation || !typed.trim()) return;
    const next = submitClozeAnswer(round, typed);
    setRound(next);
    if (next.lastEvaluation) {
      emitYumiReaction(next.lastEvaluation.passed ? 'celebrate' : 'encourage');
    }
  }

  function pickChoice(choice: string) {
    if (!round || evaluation) return;
    const next = submitClozeAnswer(round, choice);
    setRound(next);
    if (next.lastEvaluation) {
      emitYumiReaction(next.lastEvaluation.passed ? 'celebrate' : 'encourage');
    }
  }

  function nextSentence() {
    if (!round) return;
    stop();
    const next = advanceClozeRound(round);
    setRound(next);
    setTyped('');
    if (next.completed) emitYumiReaction('celebrate');
  }

  const pose: YumiPose | undefined = playingUrl
    ? 'listen'
    : completed || evaluation?.passed
      ? 'proud'
      : evaluation && !evaluation.passed
        ? 'curious'
        : undefined;

  const summary = round?.completed ? summarizeClozeRound(round) : null;

  return <section className="cloze-shell stack-large" aria-labelledby="cloze-title">
    <YumiArtHeader
      headingId="cloze-title"
      title={t('title')}
      detail={t('intro')}
      motif="journal"
      poseOverride={pose}
      beat={round?.evaluations.length || undefined}
    />

    {!round ? (
      <ClozeSetupView mode={preferredMode} onModeChange={switchMode} onStart={startRound} />
    ) : summary ? (
      <ClozeSummaryView summary={summary} headingRef={headingRef} onRestart={startRound} />
    ) : !current ? <p className="panel muted">{t('empty')}</p> : <div className="panel stack-large">
      <div className="between">
        <div className="cloze-mode-switch" role="group" aria-label={t('mode')}>
          <button type="button" aria-pressed={round.mode === 'choice'} disabled={!!evaluation}
            onClick={() => switchMode('choice')}>{t('modeChoice')}</button>
          <button type="button" aria-pressed={round.mode === 'type'} disabled={!!evaluation}
            onClick={() => switchMode('type')}>{t('modeType')}</button>
        </div>
        <Button type="button" variant="plain" onClick={() => { stop(); setRound(null); }}>{t('restart')}</Button>
      </div>

      <div className="cloze-progress">
        <span className="small muted mono-value">
          {t('progress', { current: round.index + 1, total: round.items.length })}
        </span>
        <progress className="progress-meter"
          aria-label={t('progress', { current: round.index + 1, total: round.items.length })}
          value={round.index + (evaluation ? 1 : 0)} max={round.items.length} />
      </div>

      <div className="cloze-sentence-card">
        <p className="cloze-sentence" lang={current.lang}>
          {current.before}
          <span className="cloze-blank" data-state={evaluation ? (evaluation.passed ? 'correct' : 'incorrect') : undefined}>
            {evaluation ? current.answer : '____'}
          </span>
          {current.after}
        </p>
        <p className="small muted"><span>{t('meaningCue')}: </span><span>{current.cue}</span></p>
        {current.audioUrl && (
          <button type="button" className="cloze-audio-btn"
            aria-pressed={playingUrl === current.audioUrl}
            onClick={() => toggle(current.audioUrl)}>
            <VolumeIcon width={18} height={18} />
            <span>{player('listen')}</span>
          </button>
        )}
      </div>

      {round.mode === 'choice' ? <div className="cloze-choices">
        {current.choices.map((choice, index) => {
          const isSubmitted = evaluation?.submitted === choice;
          const isAnswer = choice.toLowerCase() === current.answer.toLowerCase();
          const state = evaluation ? (isAnswer ? 'correct' : isSubmitted ? 'incorrect' : undefined) : undefined;
          return <button key={choice} ref={index === 0 ? firstChoiceRef : undefined} type="button" className="choice"
            disabled={!!evaluation} data-state={state} onClick={() => pickChoice(choice)}>
            <span lang={current.lang}>{choice}</span>
            {evaluation && isAnswer && <CheckIcon width={18} height={18} aria-hidden="true" />}
          </button>;
        })}
      </div> : !evaluation && <form className="stack" onSubmit={submitTyped}>
        <label className="field">
          <span>{t('answerLabel')}</span>
          <input ref={inputRef} className="control" lang={current.lang} value={typed}
            onChange={(event) => setTyped(event.currentTarget.value)} />
        </label>
        <div><Button type="submit" disabled={!typed.trim()}>{t('check')}</Button></div>
      </form>}

      <div aria-live="polite">
        {evaluation && <div className="feedback stack" data-verdict={evaluation.grade.verdict}>
          <p className="feedback-title"><TideMark verdict={evaluation.grade.verdict} /><strong>
            {evaluation.grade.verdict === 'correct' ? t('correct')
              : evaluation.grade.verdict === 'almost' ? t('almost')
              : t('incorrect', { answer: current.answer })}
          </strong></p>
          <p className="small"><span className="muted">{t('fullSentence')}: </span><strong lang={current.lang}>{current.fullSentence}</strong></p>
          {current.explanation && <p className="small muted">{current.explanation}</p>}
          <div className="line small muted">
            <span>{t('sourceLabel')}: {t(attributionTitleKey(current.attribution.kind))}</span>
            {current.attribution.sourceUrl && (
              <a className="text-link" href={current.attribution.sourceUrl} target="_blank" rel="noopener noreferrer">{t('sourceLink')}</a>
            )}
            {current.attribution.licenseUrl && (
              <a className="text-link" href={current.attribution.licenseUrl} target="_blank" rel="noopener noreferrer">{current.attribution.license}</a>
            )}
          </div>
        </div>}
      </div>

      {evaluation && <div>
        <Button ref={nextButtonRef} type="button" onClick={nextSentence}>
          {round.index === round.items.length - 1 ? t('showResult') : t('next')}
        </Button>
      </div>}
    </div>}
  </section>;
}
