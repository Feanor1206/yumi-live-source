'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useStore } from 'zustand';
import { useFinishSession, useSession, useSubmitAnswer } from '@/features/learn/session-hooks';
import { emitYumiReaction } from '@/features/yumi/pet-events';
import { Link, useRouter } from '@/i18n/navigation';
import { prefetchAudio } from '@/player/audio';
import { exercises, prefetchExerciseTypes } from '@/player/exercises/registry';
import { useLessonMotion } from '@/player/motion';
import { disableExercise } from '@/player/settings';
import { createPlayerStore, type ActiveSession, type AnswerResult, type Exercise, type ResponseValue } from '@/player/store';
import { LoadError, Loading } from '@/components/status';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/progress-bar';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import { ResultFeedback } from './result-feedback';

function Question({ item, feedback, pending, error, errorDetail, advance, submit }: {
  item: Exercise; feedback: AnswerResult | null; pending: boolean; error: boolean; errorDetail?: unknown;
  advance: () => void; submit: (value: ResponseValue, elapsed: number, hints: number) => void;
}) {
  const t = useTranslations('player');
  const common = useTranslations('common');
  const promptRef = useLessonMotion('yumi-question');
  const heading = useRef<HTMLHeadingElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const [began] = useState(() => Date.now());
  const [answer, setAnswer] = useState<ResponseValue | null>(null);
  const [hints, setHints] = useState(false);
  const [preference, setPreference] = useState(false);
  const ExerciseComponent = exercises[item.type];

  useEffect(() => {
    heading.current?.focus();
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const button = action.current;
    const focused = document.activeElement;
    if (button && (focused === document.body || button.form?.contains(focused))) button.focus();
  }, [feedback]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (feedback) advance();
    else if (answer && !pending) submit(answer, Math.max(0, Math.min(3_600_000, Date.now() - began)), hints ? 1 : 0);
  }

  function handleShortcut(event: KeyboardEvent<HTMLFormElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.repeat
      || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = event.target;
    if (!(target instanceof Element) || target.closest('input, textarea, select, [contenteditable]')) return;

    if (item.type === 'multiple_choice' && !feedback && !pending && /^[1-4]$/.test(event.key)) {
      const choice = item.choices?.[Number(event.key) - 1];
      if (choice) {
        event.preventDefault();
        setAnswer({ choice_id: choice.choice_id });
      }
      return;
    }

    if (event.key !== 'Enter' || (!feedback && (!answer || pending))) return;
    const control = target.closest('a[href], audio, button, summary, video');
    if (control && !(item.type === 'multiple_choice' && control.matches('.choice[aria-pressed="true"]'))) return;
    event.preventDefault();
    event.currentTarget.requestSubmit();
  }

  return <form className="panel stack-large" onSubmit={handleSubmit} onKeyDown={handleShortcut}>
    <div className="stack" ref={promptRef}>
      {item.requeued && <p className="small muted">{t('retryQuestion')}</p>}
      <h2 ref={heading} tabIndex={-1}>{t(item.type)}</h2>
      {item.prompt?.text && <div className="player-prompt-callout">
        <span className="player-prompt-lang">{common(item.prompt_lang)}</span>
        <p className="player-prompt-text" lang={item.prompt_lang}>{item.prompt.text}</p>
      </div>}
      {item.prompt?.audio_url && item.type !== 'listen_type' && item.type !== 'speak' && <audio controls preload="auto" src={item.prompt.audio_url} aria-label={t('listen')} />}
    </div>
    <ExerciseComponent exercise={item} answer={answer} feedback={feedback} onAnswer={setAnswer} disabled={!!feedback || pending} />
    {!!item.hints?.length && <div className="stack">
      <div><Button type="button" onClick={() => setHints(true)} disabled={hints || pending || !!feedback} variant="plain">{t('hint')}</Button></div>
      {hints && <ul className="small muted">{item.hints.map((hint) => <li key={`${hint.token}-${hint.gloss}`}><span lang={item.prompt_lang}>{hint.token}</span>{' · '}<span lang={item.answer_lang}>{hint.gloss}</span></li>)}</ul>}
    </div>}
    {(item.type === 'listen_type' || item.type === 'speak') && <div>
      <Button type="button" variant="plain" disabled={preference} onClick={() => {
        disableExercise(item.type === 'listen_type' ? 'allow_listen' : 'allow_speak'); setPreference(true);
      }}>{t(item.type === 'listen_type' ? 'noListen' : 'noSpeak')}</Button>
      {preference && <p role="status" className="small muted">{t('futurePreference')}</p>}
    </div>}
    <ResultFeedback item={item} answer={answer} result={feedback} />
    {error && <LoadError error={errorDetail} />}
    <Button ref={action} type="submit" aria-keyshortcuts="Enter" disabled={!feedback && (!answer || pending)}>{feedback ? common('continue') : pending ? t('checking') : t('check')}</Button>
  </form>;
}

function ActivePlayer({ initial }: { initial: ActiveSession }) {
  const [store] = useState(() => {
    const next = createPlayerStore(); next.getState().load(initial); return next;
  });
  const [initialExercises] = useState(() => initial.exercises);
  const { open: leave, setOpen: setLeave, close: closeLeave, triggerRef: leaveTrigger, cancelRef: stayButton } = useConfirmDialog();
  const [audio, setAudio] = useState<{ loaded: number; total: number } | null>(null);
  const completeButton = useRef<HTMLButtonElement>(null);
  const state = useStore(store);
  const answer = useSubmitAnswer(initial.session_id);
  const finish = useFinishSession(initial.session_id);
  const router = useRouter();
  const t = useTranslations('player');

  useEffect(() => {
    const controller = new AbortController();
    void prefetchExerciseTypes(initialExercises);
    void prefetchAudio(initialExercises, (loaded, total) => setAudio({ loaded, total }), controller.signal);
    return () => controller.abort();
  }, [initialExercises]);

  const exercise = state.queue[state.index];
  const audioReady = !!audio && audio.loaded >= audio.total;
  useEffect(() => {
    if (audioReady && !exercise) completeButton.current?.focus();
  }, [audioReady, exercise]);

  return <section className="player-shell stack-large">
    <div className="between"><h1>{t('title')}</h1><Button ref={leaveTrigger} type="button" variant="secondary" onClick={() => setLeave(true)}>{t('leave')}</Button></div>
    {leave && <div className="panel stack" role="alertdialog" aria-labelledby="leave-confirm-text"><p id="leave-confirm-text">{t('leaveConfirm')}</p><div className="line">
      <Button ref={stayButton} type="button" variant="secondary" onClick={closeLeave}>{t('stay')}</Button>
      <Button asChild><Link href="/learn">{t('backToPath')}</Link></Button>
    </div></div>}
    <div className="stack">
      <p className="small muted mono-value">{t('progress', state.progress)}</p>
      <ProgressBar max={state.progress.total || 1} value={state.progress.answered} aria-label={t('progress', state.progress)} />
    </div>
    {!audioReady ? <div role="status" className="stack"><p>{t('audioLoading')}</p>
      {audio && <ProgressBar value={audio.loaded} max={audio.total || 1} aria-label={t('audioLoading')} />}</div>
      : exercise ? <Question key={exercise.exercise_id} item={exercise} feedback={state.feedback} pending={answer.isPending} error={answer.isError} errorDetail={answer.error}
        advance={() => { answer.reset(); state.advance(); }} submit={(value, elapsed, hints) => answer.mutate({
          exercise_id: exercise.exercise_id, response: value, response_ms: elapsed, hints_used: hints,
        }, {
          onSuccess: (result) => {
            state.answer(result);
            emitYumiReaction(result.verdict === 'correct' ? 'celebrate' : 'encourage');
          },
        })} />
      : <div className="panel stack">
        {finish.isError && <LoadError error={finish.error} />}
        <div><Button ref={completeButton} disabled={finish.isPending} onClick={() => finish.mutate(undefined, {
          onSuccess: () => {
            emitYumiReaction('celebrate');
            router.replace(`/session/${initial.session_id}/done`);
          },
        })}>{t('complete')}</Button></div>
      </div>}
  </section>;
}

export function LessonPlayer({ sessionId }: { sessionId: string }) {
  const session = useSession(sessionId);
  const router = useRouter();
  const completed = session.data?.status === 'completed';
  useEffect(() => { if (completed) router.replace(`/session/${sessionId}/done`); }, [completed, router, sessionId]);

  if (session.isError) return <LoadError error={session.error} retry={() => void session.refetch()} />;
  if (!session.data || completed) return <Loading />;
  return <ActivePlayer key={sessionId} initial={session.data} />;
}
