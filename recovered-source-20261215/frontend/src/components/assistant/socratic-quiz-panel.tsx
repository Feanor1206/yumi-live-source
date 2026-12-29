'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { VolumeIcon } from '@/components/ui/icons';
import {
  advanceSocraticItem,
  buildHint,
  buildMicroQuizDeck,
  requestSocraticHint,
  selectSocraticChoice,
  startSocraticSession,
  submitSocraticAnswer,
  summarizeSocraticSession,
  type SocraticDeckSource,
  type SocraticEvaluation,
  type SocraticSeed,
  type SocraticSession,
} from '@/features/assistant/socratic';
import type { YumiPose } from '@/features/assistant/types';
import type { GradeLang } from '@/features/grading/grade';
import { useClipAudio } from '@/features/speech/use-clip-audio';
import type { Concept } from '@/features/study/hooks';
import type { WordStrength } from '@/features/study/mastery';
import { emitYumiReaction } from '@/features/yumi/pet-events';
import type { AppLocale } from '@/i18n/routing';
import { SocraticHintBox, SocraticSummaryView } from './socratic-views';

function feedbackKeyFor(evaluation: SocraticEvaluation, hintLevel: number) {
  if (evaluation.passed) return hintLevel === 0 ? 'quizCorrect' : 'quizCorrectScaffolded';
  if (evaluation.errorKind === 'vi_diacritics') return 'quizFeedbackDiacritics';
  if (evaluation.errorKind === 'word_order') return 'quizFeedbackWordOrder';
  if (evaluation.errorKind === 'bi_near_typo') return 'quizFeedbackNearTypo';
  return 'quizFeedbackTryHint';
}

export function SocraticQuizPanel({
  locale,
  learnerLang,
  targetLang,
  weakestWords,
  concepts,
  initialSource,
  seed,
  compact = false,
  onClearSeed,
  onPoseChange,
  onBeat,
  onNavigate,
}: {
  locale: AppLocale;
  learnerLang: GradeLang;
  targetLang: GradeLang;
  weakestWords: readonly WordStrength[];
  concepts: readonly Concept[];
  initialSource: SocraticDeckSource;
  seed: SocraticSeed | null;
  compact?: boolean;
  onClearSeed: () => void;
  onPoseChange: (pose: YumiPose | undefined) => void;
  onBeat: () => void;
  onNavigate?: () => void;
}) {
  const t = useTranslations('assistant');
  const common = useTranslations('common');
  const hasWeak = weakestWords.length > 0 && concepts.length > 0;
  const resolvedInitial: SocraticDeckSource = initialSource === 'weak' && !hasWeak ? 'starter' : initialSource;

  const [source, setSource] = useState<SocraticDeckSource>(resolvedInitial);
  const [prevHasWeak, setPrevHasWeak] = useState(hasWeak);
  const [userPickedSource, setUserPickedSource] = useState(false);
  const [session, setSession] = useState<SocraticSession>(() => startSocraticSession(
    buildMicroQuizDeck({
      source: resolvedInitial,
      learnerLang,
      targetLang,
      locale,
      weakestWords,
      concepts,
      seed,
    }),
  ));
  const [answer, setAnswer] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const hintBoxRef = useRef<HTMLDivElement>(null);
  const wasResolvedRef = useRef(false);
  const prevIndexRef = useRef(session.index);
  const focusInputOnCardRef = useRef(false);
  const lastReactedEvaluation = useRef<SocraticEvaluation | null>(null);
  const lastCelebratedDeck = useRef<SocraticSession['items'] | null>(null);
  const { playingUrl, toggle, stop } = useClipAudio();

  if (hasWeak !== prevHasWeak) {
    setPrevHasWeak(hasWeak);
    const untouched = session.index === 0
      && session.records.length === 0
      && session.attemptsOnCurrent === 0
      && session.hintLevel === 0
      && !session.resolved
      && !answer;
    if (hasWeak && initialSource === 'weak' && !userPickedSource && source !== 'weak' && untouched) {
      setSource('weak');
      setSession(startSocraticSession(
        buildMicroQuizDeck({
          source: 'weak',
          learnerLang,
          targetLang,
          locale,
          weakestWords,
          concepts,
          seed,
        }),
      ));
    }
  }

  const current = session.items[session.index];
  const hint = current ? buildHint(current, session.hintLevel) : null;

  useEffect(() => {
    if (playingUrl) {
      onPoseChange('listen');
      return;
    }
    if (session.completed) {
      onPoseChange(summarizeSocraticSession(session).pose);
      return;
    }
    if (session.lastEvaluation) {
      onPoseChange(session.lastEvaluation.pose);
      return;
    }
    onPoseChange(session.hintLevel > 0 ? 'curious' : undefined);
  }, [playingUrl, session, onPoseChange]);

  useEffect(() => {
    if (compact) return;
    const evaluation = session.lastEvaluation;
    if (evaluation && lastReactedEvaluation.current !== evaluation) {
      lastReactedEvaluation.current = evaluation;
      emitYumiReaction(evaluation.passed ? 'celebrate' : 'encourage');
    }
    if (session.completed && session.records.length > 0 && lastCelebratedDeck.current !== session.items) {
      lastCelebratedDeck.current = session.items;
      emitYumiReaction('celebrate');
    }
  }, [compact, session.completed, session.items, session.lastEvaluation, session.records.length]);

  useEffect(() => {
    if (session.hintLevel <= 0) return;
    const node = hintBoxRef.current;
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ block: 'nearest' });
    }
  }, [session.hintLevel]);

  useEffect(() => {
    if (session.resolved && !wasResolvedRef.current) {
      nextButtonRef.current?.focus({ preventScroll: true });
    }
    wasResolvedRef.current = session.resolved;
  }, [session.resolved]);

  useEffect(() => {
    const indexChanged = session.index !== prevIndexRef.current;
    prevIndexRef.current = session.index;
    if (!session.completed && !session.resolved && (indexChanged || focusInputOnCardRef.current)) {
      focusInputOnCardRef.current = false;
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [session.index, session.completed, session.resolved, session.items]);

  function startNew(nextSource: SocraticDeckSource, nextSeed: SocraticSeed | null = null) {
    stop();
    setSource(nextSource);
    if (!nextSeed) onClearSeed();
    const deck = buildMicroQuizDeck({
      source: nextSource,
      learnerLang,
      targetLang,
      locale,
      weakestWords,
      concepts,
      seed: nextSeed,
    });
    setSession(startSocraticSession(deck));
    setAnswer('');
  }

  function recordResolution(next: SocraticSession) {
    setSession(next);
    if (next.resolved) onBeat();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!answer.trim() || session.resolved) return;
    recordResolution(submitSocraticAnswer(session, answer));
  }

  function handleHint() {
    const next = requestSocraticHint(session);
    recordResolution(next);
    if (!next.resolved && next.hintLevel < 3) inputRef.current?.focus({ preventScroll: true });
  }

  function handleNext() {
    stop();
    setSession((prev) => advanceSocraticItem(prev));
    setAnswer('');
  }

  if (session.completed || !current) {
    return (
      <SocraticSummaryView
        summary={summarizeSocraticSession(session)}
        onRestart={() => {
          focusInputOnCardRef.current = true;
          startNew(source);
        }}
        onNavigate={onNavigate}
      />
    );
  }

  const promptInstruction = current.answerLang === 'bi' ? t('quizPromptBi') : t('quizPromptVi');
  const progressText = t('quizProgress', { current: session.index + 1, total: session.items.length });

  return (
    <div className="stack-large">
      <div className="panel stack">
        <div className="between">
          <div className="stack">
            <h2>{t('quizTitle')}</h2>
            <p className="small muted">{t('quizIntro')}</p>
          </div>
          <label className="field w-fit">
            <span>{t('quizDeck')}</span>
            <select
              className="control"
              value={source}
              onChange={(event) => {
                const value = event.currentTarget.value;
                if (value === 'weak' || value === 'starter' || value === 'compounds') {
                  setUserPickedSource(true);
                  startNew(value);
                }
              }}
            >
              {hasWeak && <option value="weak">{t('quizDeckWeak')}</option>}
              <option value="starter">{t('quizDeckStarter')}</option>
              <option value="compounds">{t('quizDeckCompounds')}</option>
            </select>
          </label>
        </div>

        <div className="assistant-progress">
          <span className="small muted mono-value">{progressText}</span>
          <progress
            className="progress-meter"
            aria-label={progressText}
            value={session.index + (session.resolved ? 1 : 0)}
            max={session.items.length}
          />
        </div>

        <div className="assistant-socratic-prompt stack">
          <div className="between">
            <span className="small muted">{promptInstruction}</span>
            {current.audioUrl && (
              <button
                type="button"
                className="assistant-audio-btn"
                aria-label={t(playingUrl === current.audioUrl ? 'stopAudio' : 'playAudio')}
                aria-pressed={playingUrl === current.audioUrl}
                onClick={() => toggle(current.audioUrl)}
              >
                <VolumeIcon width={18} height={18} />
              </button>
            )}
          </div>
          <p className="assistant-socratic-term" lang={current.promptLang}>{current.prompt}</p>
        </div>

        {!session.resolved && (
          <form className="stack" onSubmit={handleSubmit}>
            <label className="field">
              <span>{t('quizAnswerLabel')} ({common(current.answerLang)})</span>
              <input
                ref={inputRef}
                className="control"
                lang={current.answerLang}
                value={answer}
                onChange={(event) => setAnswer(event.currentTarget.value)}
              />
            </label>
            <div className="line">
              <Button type="submit" disabled={!answer.trim()}>{t('quizCheck')}</Button>
              {session.hintLevel < 4 && (
                <Button type="button" variant="secondary" onClick={handleHint}>
                  {t('quizHint', { level: Math.min(4, session.hintLevel + 1) })}
                </Button>
              )}
            </div>
          </form>
        )}

        <div ref={hintBoxRef} aria-live="polite">
          {hint && (
            <SocraticHintBox
              hint={hint}
              item={current}
              resolved={session.resolved}
              playingUrl={playingUrl}
              onToggleAudio={toggle}
              onChoose={(choice) => recordResolution(selectSocraticChoice(session, choice))}
            />
          )}
        </div>

        <div aria-live="polite">
          {session.lastEvaluation && (
            <div
              className="feedback stack"
              data-verdict={session.lastEvaluation.passed ? 'correct' : session.lastEvaluation.selfRepairPrompt ? 'almost' : 'incorrect'}
            >
              <p><strong>{t(feedbackKeyFor(session.lastEvaluation, session.hintLevel))}</strong></p>
              {session.resolved && session.hintLevel < 4 && (
                <p><strong lang={current.answerLang}>{current.answer}</strong></p>
              )}
            </div>
          )}
        </div>

        {session.resolved && (
          <div>
            <Button ref={nextButtonRef} type="button" onClick={handleNext}>
              {session.index === session.items.length - 1 ? t('quizFinish') : t('quizNext')}
            </Button>
          </div>
        )}
      </div>
      <p className="small muted">{t('quizLocalNote')}</p>
    </div>
  );
}

export default SocraticQuizPanel;
