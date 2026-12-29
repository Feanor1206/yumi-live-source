'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { LoadError, Loading } from '@/components/status';
import { Link } from '@/i18n/navigation';
import { StudyHeading } from '@/components/study/study-heading';
import { playChime } from '@/features/audio/tactile-chimes';
import { useCurrentUser } from '@/features/auth/hooks';
import { recordDailyQuestProgress } from '@/features/learn/daily-quests';
import { useCourses } from '@/features/learn/hooks';
import {
  advanceRecallSprint,
  buildRecallDeck,
  buildRecallHint,
  readRecallBest,
  requestRecallHint,
  saveRecallBest,
  selectRecallChoice,
  startRecallSprint,
  submitRecallAnswer,
  summarizeRecallSprint,
  type ConfidenceLevel,
  type RecallDirection,
  type RecallPersonalBest,
  type RecallSource,
  type RecallSprint as RecallSprintState,
} from '@/features/play/recall';
import { useClipAudio } from '@/features/speech/use-clip-audio';
import { useMyWords, type Concept } from '@/features/study/hooks';
import { useMnemonics, useSavedWords } from '@/features/study/mnemonic-hooks';
import { indexMnemonicsByConcept } from '@/features/study/mnemonics';
import { emitYumiReaction } from '@/features/yumi/pet-events';
import { RecallFeedbackCard, RecallHintBox, RecallReportView } from './recall-feedback';
import {
  RecallAnswerForm,
  RecallPromptCard,
  RecallSetupView,
  RecallSourceBadge,
  type RoundSize,
} from './recall-views';

const deterministicShuffle = <T,>(entries: readonly T[]) => [...entries];

type ActiveSprint = {
  sprint: RecallSprintState;
  resolvedSource: RecallSource;
  usesApicsAttribution: boolean;
  direction: RecallDirection;
  previousBest: RecallPersonalBest | null;
  isFilteredRetest: boolean;
};

export function RecallSprint({ initialSource = 'weak' }: { initialSource?: RecallSource }) {
  const t = useTranslations('recall');
  const locale = useLocale() === 'vi' ? 'vi' : 'en';

  const profile = useCurrentUser();
  const user = profile.data;
  const userId = user?.id ?? 'guest';
  const courseId = user?.active_course_id ?? null;
  const courses = useCourses().data ?? [];
  const activeCourse = courses.find((entry) => entry.id === courseId) ?? null;
  const learnerLang = activeCourse?.learner_lang ?? 'vi';
  const targetLang = activeCourse?.target_lang ?? 'bi';

  const wordsQuery = useMyWords(courseId, 'weakest');
  const savedWordsQuery = useSavedWords(user?.id);
  const mnemonicsQuery = useMnemonics(user?.id);
  const { playingUrl, toggle, stop } = useClipAudio();

  const weakestWords = useMemo(
    () => (wordsQuery.data?.pages ?? []).flatMap((page) => page.items),
    [wordsQuery.data],
  );
  const concepts = useMemo(() => {
    const byId = new Map<string, Concept>();
    for (const page of wordsQuery.data?.pages ?? []) {
      for (const concept of page.concepts) byId.set(concept.concept_id, concept);
    }
    return [...byId.values()];
  }, [wordsQuery.data]);

  const savedWords = useMemo(() => savedWordsQuery.data ?? [], [savedWordsQuery.data]);
  const mnemonicMap = useMemo(() => indexMnemonicsByConcept(mnemonicsQuery.data ?? []), [mnemonicsQuery.data]);

  const [direction, setDirection] = useState<RecallDirection>('productive');
  const [roundSize, setRoundSize] = useState<RoundSize>(6);
  const [active, setActive] = useState<ActiveSprint | null>(null);
  const [typed, setTyped] = useState('');
  const [confidence, setConfidence] = useState<ConfidenceLevel>('shaky');
  const [savedBest, setSavedBest] = useState<{ best: RecallPersonalBest; isNewBest: boolean } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const firstChoiceRef = useRef<HTMLButtonElement>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement>(null);

  const previewDeck = useMemo(() => buildRecallDeck({
    source: initialSource,
    direction,
    // Count up to the largest selectable round so the labels reflect the actual notebook.
    roundSize: initialSource === 'saved' ? 10 : roundSize,
    learnerLang,
    targetLang,
    locale,
    weakestWords,
    concepts,
    savedWords,
    shuffleFn: deterministicShuffle,
  }), [initialSource, direction, roundSize, learnerLang, targetLang, locale, weakestWords, concepts, savedWords]);

  const currentCard = active && !active.sprint.completed ? active.sprint.queue[active.sprint.index] : null;
  const lastFeedback = active?.sprint.lastFeedback ?? null;
  const isCompleted = Boolean(active?.sprint.completed);
  const hintTier = active?.sprint.hintTier ?? 0;

  useEffect(() => {
    if (!currentCard || lastFeedback) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey) return;
      if (event.key === '1') { event.preventDefault(); setConfidence('sure'); }
      else if (event.key === '2') { event.preventDefault(); setConfidence('shaky'); }
      else if (event.key === '3') { event.preventDefault(); setConfidence('guessing'); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentCard, lastFeedback]);

  useEffect(() => {
    if (isCompleted) resultHeadingRef.current?.focus({ preventScroll: true });
    else if (lastFeedback) nextButtonRef.current?.focus({ preventScroll: true });
    else if (currentCard) inputRef.current?.focus({ preventScroll: true });
  }, [isCompleted, currentCard, lastFeedback]);

  useEffect(() => {
    if (!currentCard || lastFeedback || hintTier !== 3) return;
    (firstChoiceRef.current ?? inputRef.current)?.focus({ preventScroll: true });
  }, [currentCard, lastFeedback, hintTier]);

  function startSprint(filterConceptIds?: readonly string[]) {
    stop();
    const isFilteredRetest = Boolean(filterConceptIds?.length);
    const deck = buildRecallDeck({
      source: initialSource,
      direction,
      roundSize,
      learnerLang,
      targetLang,
      locale,
      weakestWords,
      concepts,
      savedWords,
      filterConceptIds,
    });
    if (!deck.cards.length) return;
    const previousBest = isFilteredRetest ? null : readRecallBest(userId, deck.resolvedSource, direction);
    setActive({
      sprint: startRecallSprint(deck.cards),
      resolvedSource: deck.resolvedSource,
      usesApicsAttribution: deck.usesApicsAttribution,
      direction,
      previousBest,
      isFilteredRetest,
    });
    setTyped('');
    setConfidence('shaky');
    setSavedBest(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!active || !currentCard || lastFeedback || !typed.trim()) return;
    const nextSprint = submitRecallAnswer(active.sprint, typed, confidence);
    setActive({ ...active, sprint: nextSprint });
    if (nextSprint.lastFeedback) {
      playChime(nextSprint.lastFeedback.grade.verdict);
      emitYumiReaction(nextSprint.lastFeedback.grade.verdict === 'correct' ? 'celebrate' : 'encourage');
    }
  }

  function handleAdvance() {
    if (!active) return;
    stop();
    const nextSprint = advanceRecallSprint(active.sprint);
    if (nextSprint.completed) {
      recordDailyQuestProgress('recall', user?.id);
      if (!active.isFilteredRetest) {
        const report = summarizeRecallSprint(nextSprint);
        const updatedBest = saveRecallBest(userId, active.resolvedSource, active.direction, report);
        const isNewBest = Boolean(
          updatedBest && (active.previousBest === null || report.accuracy > active.previousBest.bestAccuracy),
        );
        if (updatedBest) setSavedBest({ best: updatedBest, isNewBest });
      }
      emitYumiReaction('celebrate');
    }
    setActive({ ...active, sprint: nextSprint });
    setTyped('');
    setConfidence('shaky');
  }

  const hint = currentCard && active ? buildRecallHint(currentCard, active.sprint.hintTier, mnemonicMap.get(currentCard.conceptId)) : null;
  const report = active?.sprint.completed ? summarizeRecallSprint(active.sprint) : null;
  const showApicsCredit = active ? active.usesApicsAttribution : previewDeck.usesApicsAttribution;

  let savedNotice = null;
  if (!active && initialSource === 'saved') {
    if (profile.isPending || savedWordsQuery.isPending) {
      savedNotice = <Loading variant="list" />;
    } else if (profile.isError || savedWordsQuery.isError) {
      const failed = profile.isError ? profile : savedWordsQuery;
      savedNotice = <LoadError error={failed.error} retry={() => void failed.refetch()} />;
    } else if (!previewDeck.cards.length) {
      savedNotice = <div className="panel stack"><h2>{t('savedEmpty')}</h2>
        <p>{t('savedEmptyHint')}</p>
        <div><Link className="button button-primary" href="/dictionary">{t('savedEmptyCta')}</Link></div>
      </div>;
    }
  }

  return <section className="recall-shell stack-large" aria-labelledby="recall-title">
    <StudyHeading id="recall-title" title={t('title')} detail={active ? undefined : t('intro')} />

    {!active ? savedNotice ?? (
      <RecallSetupView
        savedCount={initialSource === 'saved' ? previewDeck.cards.length : undefined}
        direction={direction}
        roundSize={roundSize}
        resolvedSource={previewDeck.resolvedSource}
        onDirectionChange={setDirection}
        onRoundSizeChange={setRoundSize}
        onStart={() => startSprint()}
      />
    ) : report ? (
      <RecallReportView
        report={report}
        savedBest={savedBest}
        headingRef={resultHeadingRef}
        onRestart={() => startSprint()}
        onRetestBreakthroughs={(ids) => startSprint(ids)}
      />
    ) : currentCard && <div className="panel stack-large">
      <div className="between">
        <div className="line">
          <RecallSourceBadge source={active.resolvedSource} />
          {currentCard.requeueCount > 0 && <span className="chip">{t('requeuedBadge')}</span>}
        </div>
        <Button type="button" variant="plain" onClick={() => { stop(); setActive(null); }}>{t('restart')}</Button>
      </div>

      <div className="recall-progress">
        <span className="small muted mono-value">
          {t('progress', { current: active.sprint.index + 1, total: active.sprint.queue.length })}
        </span>
        <progress className="progress-meter"
          aria-label={t('progress', { current: active.sprint.index + 1, total: active.sprint.queue.length })}
          value={active.sprint.index + (lastFeedback ? 1 : 0)} max={active.sprint.queue.length} />
      </div>

      <RecallPromptCard card={currentCard} playingUrl={playingUrl} onToggleAudio={toggle} />

      {!lastFeedback && (
        <RecallAnswerForm
          card={currentCard}
          typed={typed}
          confidence={confidence}
          hintTier={active.sprint.hintTier}
          inputRef={inputRef}
          onTypedChange={setTyped}
          onConfidenceChange={setConfidence}
          onHint={() => setActive({ ...active, sprint: requestRecallHint(active.sprint) })}
          onSubmit={handleSubmit}
        />
      )}

      <div aria-live="polite">
        {hint && hint.tier > 0 && !lastFeedback && (
          <RecallHintBox
            hint={hint}
            answerLang={currentCard.answerLang}
            firstChoiceRef={firstChoiceRef}
            onChoose={(choice) => {
              const nextSprint = selectRecallChoice(active.sprint, choice, confidence);
              setActive({ ...active, sprint: nextSprint });
              if (nextSprint.lastFeedback) {
                playChime(nextSprint.lastFeedback.grade.verdict);
                emitYumiReaction(nextSprint.lastFeedback.grade.verdict === 'correct' ? 'celebrate' : 'encourage');
              }
            }}
          />
        )}
        {lastFeedback && (
          <RecallFeedbackCard
            card={currentCard}
            feedback={lastFeedback}
            playingUrl={playingUrl}
            onToggleAudio={toggle}
            userId={user?.id}
            mnemonic={mnemonicMap.get(currentCard.conceptId)}
          />
        )}
      </div>

      {lastFeedback && <div>
        <Button ref={nextButtonRef} type="button" onClick={handleAdvance}>
          {active.sprint.index === active.sprint.queue.length - 1 ? t('seeReport') : t('next')}
        </Button>
      </div>}
    </div>}

    {showApicsCredit && (
      <footer className="small muted recall-attribution">
        <p>{t('apicsCredit')}</p>
        <div className="line">
          <a href="https://apics-online.info/contributions/23" className="text-link" target="_blank" rel="noopener noreferrer">APiCS</a>
          <a href="https://creativecommons.org/licenses/by/4.0/" className="text-link" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>
        </div>
      </footer>
    )}
  </section>;
}
