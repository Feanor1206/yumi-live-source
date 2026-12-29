'use client';

import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { playChime } from '@/features/audio/tactile-chimes';
import { getStarterConcepts } from '@/features/content/samples';
import { gradeAnswer, normalize, type GradeResult } from '@/features/grading/grade';
import type { weeklyMistakeRound } from '@/features/mistakes/mistakes';
import { useMnemonics } from '@/features/study/mnemonic-hooks';
import { formatMnemonicHint, indexMnemonicsByConcept } from '@/features/study/mnemonics';
import { Loading } from '@/components/status';
import { Button } from '@/components/ui/button';
import { YumiProp } from '@/components/yumi/art';

const MnemonicEditor = dynamic(() => import('./mnemonic-editor'), { loading: () => <Loading /> });

export type MistakePracticeRound = NonNullable<ReturnType<typeof weeklyMistakeRound>>;
type PracticeMode = 'reveal' | 'recall';
type Confidence = 'sure' | 'shaky' | 'guessing';
type QueuedCard = MistakePracticeRound['cards'][number] & { retry?: boolean };

const confidenceLevels = [
  { value: 'sure', key: 'confidenceSure' },
  { value: 'shaky', key: 'confidenceShaky' },
  { value: 'guessing', key: 'confidenceGuessing' },
] as const;

function resolveCardConceptId(card: QueuedCard | undefined): string {
  if (!card) return '';
  const targetNorm = normalize(card.answer, card.answerLang);
  const cueNorm = card.cue ? normalize(card.cue, card.promptLang) : '';
  for (const concept of getStarterConcepts()) {
    const matchesAnswer = concept.expressions.some(
      (expr) => expr.lang === card.answerLang && normalize(expr.text, card.answerLang) === targetNorm,
    );
    if (matchesAnswer) return concept.concept_id;
    if (cueNorm) {
      const matchesCue = concept.expressions.some(
        (expr) => expr.lang === card.promptLang && normalize(expr.text, card.promptLang) === cueNorm,
      );
      if (matchesCue) return concept.concept_id;
    }
  }
  return `mistake:${card.answerLang}:${targetNorm || card.answer.trim().toLowerCase()}`;
}

export function MistakeRound({
  round,
  userId,
  exit,
}: {
  round: MistakePracticeRound;
  userId?: string | null;
  exit: () => void;
}) {
  const t = useTranslations('mistakes');
  const common = useTranslations('common');
  const player = useTranslations('player');
  const recall = useTranslations('recall');
  const mnemonicsT = useTranslations('mnemonics');
  const drawerId = useId();

  const [mode, setMode] = useState<PracticeMode>('reveal');
  const [queue, setQueue] = useState<QueuedCard[]>(() => round.cards.map((card) => ({ ...card })));
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [typed, setTyped] = useState('');
  const [confidence, setConfidence] = useState<Confidence>('shaky');
  const [graded, setGraded] = useState<{ result: GradeResult; requeued: boolean; breakthrough: boolean } | null>(null);
  const [showMnemonicDrawer, setShowMnemonicDrawer] = useState(false);

  const heading = useRef<HTMLHeadingElement>(null);
  const continueButton = useRef<HTMLButtonElement>(null);
  const card = queue[index];

  const mnemonicsQuery = useMnemonics(userId);
  const mnemonicMap = useMemo(
    () => indexMnemonicsByConcept(mnemonicsQuery.data ?? []),
    [mnemonicsQuery.data],
  );
  const conceptId = useMemo(() => resolveCardConceptId(card), [card]);
  const existingMnemonic = conceptId ? mnemonicMap.get(conceptId) : undefined;
  const mnemonicPreview = existingMnemonic ? formatMnemonicHint(existingMnemonic) : '';

  useEffect(() => { heading.current?.focus(); }, [index]);
  useEffect(() => { if (graded) continueButton.current?.focus(); }, [graded]);

  function switchMode(next: PracticeMode) {
    if (next === mode) return;
    setMode(next);
    setRevealed(false);
    setTyped('');
    setGraded(null);
    setShowMnemonicDrawer(false);
  }

  function advance() {
    setRevealed(false);
    setTyped('');
    setGraded(null);
    setConfidence('shaky');
    setShowMnemonicDrawer(false);
    setIndex((current) => current + 1);
  }

  function checkRecall(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!card || graded || !typed.trim()) return;
    const result = gradeAnswer({ answer: typed, accepted: [card.answer], lang: card.answerLang });
    const shouldRequeue = result.verdict !== 'correct' && !card.retry;
    const breakthrough = confidence === 'sure' && result.verdict === 'incorrect';
    playChime(result.verdict);
    if (shouldRequeue) {
      setQueue((current) => [...current, { ...card, retry: true }]);
    }
    setGraded({ result, requeued: shouldRequeue, breakthrough });
  }

  const canAttachHook = Boolean(conceptId) && ((mode === 'reveal' && revealed) || (mode === 'recall' && Boolean(graded)));

  return <section className="panel stack-large mistake-round">
    <div className="between">
      <h2 ref={heading} tabIndex={-1}>{card ? t('weekly') : t('complete')}</h2>
      {card && <span className="small muted mono-value">{t('position', { position: index + 1, count: queue.length })}</span>}
    </div>
    {card ? <>
      <div className="mistake-mode-switch" role="group" aria-label={t('practiceMode')}>
        <button type="button" aria-pressed={mode === 'reveal'} onClick={() => switchMode('reveal')}>{t('modeReveal')}</button>
        <button type="button" aria-pressed={mode === 'recall'} onClick={() => switchMode('recall')}>{t('modeRecall')}</button>
      </div>
      <div className="stack">
        <p className="small muted">{player(card.type)}</p>
        {card.cue && <p lang={card.promptLang} className="mistake-cue">{card.cue}</p>}
        {card.audioUrl && <audio controls preload="none" src={card.audioUrl} aria-label={player('listen')} />}
        {mode === 'reveal' ? <div aria-live="polite">
          {revealed && <p className="mistake-reveal yumi-inline-feedback">
            <span>{player('correctAnswer')} </span><strong lang={card.answerLang}>{card.answer}</strong>
            <YumiProp prop="notes" loading="eager" />
          </p>}
        </div> : <form className="stack" onSubmit={checkRecall}>
          <label className="field">
            <span>{player('answer')}</span>
            <input className="control" lang={card.answerLang} value={typed} placeholder={t('answerPlaceholder')}
              disabled={!!graded} onChange={(event) => setTyped(event.currentTarget.value)} />
          </label>
          <fieldset className="mistake-confidence" disabled={!!graded}>
            <legend>{recall('confidenceLabel')}</legend>
            {confidenceLevels.map(({ value, key }) => <label key={value}>
              <input type="radio" name="mistake-confidence" value={value} checked={confidence === value}
                onChange={() => setConfidence(value)} />
              {recall(key)}
            </label>)}
          </fieldset>
          {!graded && <div className="line">
            <Button type="submit" disabled={!typed.trim()}>{t('check')}</Button>
            <Button type="button" variant="plain" onClick={exit}>{t('backToNotebook')}</Button>
          </div>}
        </form>}
        {mode === 'recall' && <div aria-live="polite">
          {graded && <div className="feedback stack" data-verdict={graded.result.verdict}>
            <p className="feedback-title"><strong>{player(graded.result.verdict)}</strong></p>
            {graded.breakthrough && <p className="small"><strong>{recall('hypercorrectionTitle')}</strong></p>}
            {graded.result.verdict !== 'correct' && <p>
              <span>{player('correctAnswer')} </span>
              <strong lang={card.answerLang}>{card.answer}</strong>
            </p>}
            {graded.result.diff.length > 0 && graded.result.verdict !== 'correct' && <p className="small" lang={card.answerLang}>
              {graded.result.diff.map((segment, segmentIndex) => (
                segment.kind === 'ins' ? <ins key={segmentIndex}>{segment.text}</ins>
                  : segment.kind === 'del' ? <del key={segmentIndex}>{segment.text}</del>
                  : <span key={segmentIndex}>{segment.text}</span>
              ))}
            </p>}
            {graded.requeued && <p className="small muted">{t('requeued')}</p>}
          </div>}
        </div>}

        {canAttachHook && (
          <div className="stack mistake-hook-section">
            {mnemonicPreview && !showMnemonicDrawer && (
              <p className="mnemonic-preview small"><strong>{mnemonicsT('title')}: </strong>{mnemonicPreview}</p>
            )}
            <div className="mistake-hook-row">
              <button
                type="button"
                className="concept-action-chip"
                aria-expanded={showMnemonicDrawer}
                aria-controls={showMnemonicDrawer ? drawerId : undefined}
                onClick={() => setShowMnemonicDrawer((open) => !open)}
              >
                {existingMnemonic ? mnemonicsT('editHookInline') : mnemonicsT('addHookInline')}
              </button>
            </div>
            {showMnemonicDrawer && (
              <div id={drawerId} className="mistake-hook-drawer">
                <MnemonicEditor
                  conceptId={conceptId}
                  userId={userId}
                  initial={existingMnemonic}
                  onClose={() => setShowMnemonicDrawer(false)}
                />
              </div>
            )}
          </div>
        )}
      </div>
      {(mode === 'reveal' || graded) && <div className="line">
        <Button ref={continueButton} onClick={() => {
          if (mode === 'reveal' && !revealed) setRevealed(true);
          else advance();
        }}>{mode === 'reveal' && !revealed ? t('reveal') : common('continue')}</Button>
        <Button variant="plain" onClick={exit}>{t('backToNotebook')}</Button>
      </div>}
    </> : <>
      <p>{t('finished', { count: round.cards.length })}</p>
      <div><Button onClick={exit}>{t('backToNotebook')}</Button></div>
    </>}
  </section>;
}
