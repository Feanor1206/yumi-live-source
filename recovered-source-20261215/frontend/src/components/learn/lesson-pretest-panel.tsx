'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslations } from 'next-intl';
import type { Lesson } from '@/features/learn/hooks';
import {
  advancePretest,
  buildPretestQuestions,
  createPretestState,
  submitPretestChoice,
  summarizePretest,
  type PretestQuestion,
} from '@/features/learn/pretest';
import { useClipAudio } from '@/features/speech/use-clip-audio';
import { Button } from '@/components/ui/button';
import { CheckIcon, VolumeIcon } from '@/components/ui/icons';
import { ProgressBar } from '@/components/ui/progress-bar';

export type LessonPretestPanelProps = {
  vocabulary: readonly Lesson['vocabulary'][number][];
  initialQuestions?: readonly PretestQuestion[];
  targetLang: 'bi' | 'vi';
  locale: string;
  startPending: boolean;
  onStartLesson: () => void;
  onComplete?: () => void;
  onReset?: () => void;
};

export function LessonPretestPanel({
  vocabulary,
  initialQuestions,
  targetLang,
  locale,
  startPending,
  onStartLesson,
  onComplete,
  onReset,
}: LessonPretestPanelProps) {
  const t = useTranslations('pretest');
  const learn = useTranslations('learn');
  const common = useTranslations('common');
  const [round, setRound] = useState(0);
  const [state, setState] = useState(() =>
    createPretestState(initialQuestions ?? buildPretestQuestions(vocabulary, targetLang, { locale, seed: 0 })),
  );
  const questionHeadingRef = useRef<HTMLHeadingElement>(null);
  const summaryHeadingRef = useRef<HTMLHeadingElement>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const { playingUrl, toggle, stop } = useClipAudio();

  useEffect(() => {
    if (state.complete) {
      summaryHeadingRef.current?.focus();
      return;
    }
    if (state.lastAnswer) {
      nextButtonRef.current?.focus();
      return;
    }
    questionHeadingRef.current?.focus();
  }, [state.complete, state.lastAnswer, state.index, round]);

  if (!state.questions.length) return null;

  function handleAdvance() {
    stop();
    const nextState = advancePretest(state);
    setState(nextState);
    if (nextState.complete) onComplete?.();
  }

  function handleRetry() {
    stop();
    const nextRound = round + 1;
    setRound(nextRound);
    setState(createPretestState(buildPretestQuestions(vocabulary, targetLang, { locale, seed: nextRound })));
    onReset?.();
  }

  if (state.complete) {
    const summary = summarizePretest(state);
    return (
      <section className="lesson-pretest pretest-summary stack" aria-labelledby="lesson-pretest-done">
        <h3 ref={summaryHeadingRef} id="lesson-pretest-done" tabIndex={-1}>{t('completeTitle')}</h3>
        <p className="mono-value" aria-live="polite">
          {t('completeSummary', { correct: summary.correct, total: summary.total })}
        </p>
        <div className="line">
          <Button type="button" disabled={startPending} onClick={onStartLesson}>
            {startPending ? common('loading') : t('startLessonNow')}
          </Button>
          <Button type="button" variant="secondary" onClick={handleRetry}>
            {t('retry')}
          </Button>
        </div>
      </section>
    );
  }

  const current = state.questions[state.index];
  if (!current) return null;
  const lastAnswer = state.lastAnswer;
  const playing = !!current.audioUrl && playingUrl === current.audioUrl;
  const progressText = t('progress', { current: state.index + 1, total: state.questions.length });
  const isLast = state.index + 1 >= state.questions.length;

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!lastAnswer && /^[1-4]$/.test(event.key)) {
      const choice = current.choices[Number(event.key) - 1];
      if (choice) {
        event.preventDefault();
        setState((prev) => submitPretestChoice(prev, choice.id));
      }
      return;
    }
    if (lastAnswer && event.key === 'Enter') {
      const target = event.target;
      if (target instanceof Element && target.closest('button, a[href]')) return;
      event.preventDefault();
      handleAdvance();
    }
  }

  return (
    <section className="lesson-pretest stack" aria-labelledby="lesson-pretest-heading" onKeyDown={handleKeyDown}>
      <div className="stack pretest-head">
        <div className="between">
          <h3 ref={questionHeadingRef} id="lesson-pretest-heading" tabIndex={-1}>{t('title')}</h3>
          <span className="small muted mono-value">{progressText}</span>
        </div>
        <p className="small muted">{t('intro')}</p>
        <ProgressBar
          value={state.answers.length}
          max={state.questions.length || 1}
          aria-label={progressText}
        />
      </div>

      <div className="pretest-prompt-box">
        <div className="pretest-prompt-copy">
          <span className="pretest-prompt-lang">{common(current.promptLang)}</span>
          <p className="pretest-prompt-text" lang={current.promptLang}>{current.prompt}</p>
        </div>
        {current.audioUrl && (
          <button
            type="button"
            className={playing ? 'yumi-audio-btn yumi-audio-playing' : 'yumi-audio-btn'}
            aria-label={`${learn(playing ? 'stopWord' : 'playWord')}: ${current.prompt}`}
            aria-pressed={playing}
            onClick={() => toggle(current.audioUrl)}
          >
            <VolumeIcon className="yumi-audio-icon" />
          </button>
        )}
      </div>

      <p className="small muted">{t('prompt')}</p>
      <div className="stack">
        {current.choices.map((choice, index) => {
          const isCorrect = !!lastAnswer && choice.id === current.correctChoiceId;
          const isIncorrect = !!lastAnswer && lastAnswer.choiceId === choice.id && !lastAnswer.correct;
          const choiceState = isCorrect ? 'correct' : isIncorrect ? 'incorrect' : undefined;

          return (
            <button
              key={choice.id}
              type="button"
              className="choice"
              data-state={choiceState}
              disabled={!!lastAnswer}
              aria-keyshortcuts={String(index + 1)}
              onClick={() => setState((prev) => submitPretestChoice(prev, choice.id))}
            >
              <span className="choice-key" aria-hidden="true">{index + 1}</span>
              <span className="pretest-choice-label" lang={choice.lang}>{choice.text}</span>
              {isCorrect && <CheckIcon className="pretest-choice-check" aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      <div aria-live="polite">
        {lastAnswer && (
          <div className="feedback stack" data-verdict={lastAnswer.correct ? 'correct' : 'incorrect'}>
            <strong className="feedback-title">
              {lastAnswer.correct && <CheckIcon aria-hidden="true" />}
              {lastAnswer.correct ? t('correct') : t('incorrect', { answer: current.correctText })}
            </strong>
          </div>
        )}
      </div>

      {lastAnswer && (
        <div>
          <Button ref={nextButtonRef} type="button" onClick={handleAdvance}>
            {t(isLast ? 'finish' : 'next')}
          </Button>
        </div>
      )}
    </section>
  );
}
