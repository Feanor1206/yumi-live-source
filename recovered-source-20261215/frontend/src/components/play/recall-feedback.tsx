'use client';

import dynamic from 'next/dynamic';
import { useState, type RefObject } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { SparklesIcon, VolumeIcon } from '@/components/ui/icons';
import { YumiProp } from '@/components/yumi/art';
import type { DiffSegment } from '@/features/grading/grade';
import type {
  RecallAttemptFeedback,
  RecallCalibrationReport,
  RecallCard,
  RecallHint,
  RecallPersonalBest,
} from '@/features/play/recall';
import type { MnemonicEntry } from '@/features/study/mnemonics';
import { Link } from '@/i18n/navigation';
import { TideMark } from '@/player/tide-mark';

const LazyMnemonicEditor = dynamic(
  () => import('@/components/study/mnemonic-editor').then((mod) => mod.MnemonicEditor),
  { ssr: false },
);

function DiffSegments({ segments }: { segments: readonly DiffSegment[] }) {
  return <>
    {segments.map((segment, index) => (
      segment.kind === 'ins' ? <ins key={index}>{segment.text}</ins>
        : segment.kind === 'del' ? <del key={index}>{segment.text}</del>
        : <span key={index}>{segment.text}</span>
    ))}
  </>;
}

function InlineMnemonicRescue({
  conceptId,
  userId,
  mnemonic,
}: {
  conceptId: string;
  userId?: string | null;
  mnemonic?: MnemonicEntry;
}) {
  const mnemonics = useTranslations('mnemonics');
  const [open, setOpen] = useState(false);

  return (
    <div className="recall-mnemonic-rescue stack">
      <div>
        <Button
          type="button"
          variant="secondary"
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
        >
          <SparklesIcon width={16} height={16} />
          <span>{mnemonic ? mnemonics('editHookInline') : mnemonics('addHookInline')}</span>
        </Button>
      </div>
      {open && (
        <div className="recall-mnemonic-drawer">
          <LazyMnemonicEditor
            conceptId={conceptId}
            userId={userId}
            initial={mnemonic}
            onClose={() => setOpen(false)}
          />
        </div>
      )}
    </div>
  );
}

export function RecallHintBox({ hint, answerLang, onChoose, firstChoiceRef }: {
  hint: RecallHint;
  answerLang: RecallCard['answerLang'];
  onChoose: (choice: string) => void;
  firstChoiceRef?: RefObject<HTMLButtonElement | null>;
}) {
  const t = useTranslations('recall');
  if (hint.tier === 0) return null;

  return <div className="recall-hint-box stack">
    {hint.kind === 'skeleton' && <>
      <p className="small muted"><strong>{t('hintSkeleton')}</strong></p>
      <p className="recall-mask" lang={answerLang}>{hint.masked}</p>
    </>}
    {hint.kind === 'mnemonic' && <>
      <p className="small muted"><strong>{t('hintMnemonic')}</strong></p>
      <p>{hint.mnemonicText}</p>
    </>}
    {hint.kind === 'pattern' && <>
      <p className="small muted"><strong>{t('hintCue')}</strong></p>
      <p className="recall-mask" lang={answerLang}>{hint.pattern}</p>
    </>}
    {hint.kind === 'choices' && <>
      <p className="small muted"><strong>{t('hintChoices')}</strong></p>
      <div className="stack">
        {hint.choices.map((choice, index) => <button key={choice} ref={index === 0 ? firstChoiceRef : undefined} type="button" className="choice"
          onClick={() => onChoose(choice)}>
          <span lang={answerLang}>{choice}</span>
        </button>)}
      </div>
    </>}
  </div>;
}

export function RecallFeedbackCard({ card, feedback, playingUrl, onToggleAudio, userId, mnemonic }: {
  card: RecallCard;
  feedback: RecallAttemptFeedback;
  playingUrl: string | null;
  onToggleAudio: (url?: string) => void;
  userId?: string | null;
  mnemonic?: MnemonicEntry;
}) {
  const t = useTranslations('recall');
  const player = useTranslations('player');
  const showRescueDrawer = feedback.isBreakthrough || feedback.requeued || feedback.grade.verdict === 'incorrect';

  if (feedback.isBreakthrough) {
    return <div className="recall-breakthrough stack yumi-inline-feedback">
      <YumiProp prop="notes" loading="eager" />
      <p className="recall-breakthrough-title">{t('hypercorrectionTitle')}</p>
      <p className="small">{t('hypercorrectionBody')}</p>
      <p><span>{player('correctAnswer')}: </span><strong lang={card.answerLang}>{card.answer}</strong></p>
      {feedback.grade.diff.length > 0 && (
        <p className="recall-diff feedback" data-verdict="incorrect" lang={card.answerLang}>
          <DiffSegments segments={feedback.grade.diff} />
        </p>
      )}
      {feedback.requeued && <p className="small muted">{t('requeueNote')}</p>}
      <InlineMnemonicRescue key={feedback.cardId} conceptId={card.conceptId} userId={userId} mnemonic={mnemonic} />
    </div>;
  }

  return <div className="feedback stack" data-verdict={feedback.grade.verdict}>
    <div className="between">
      <p className="feedback-title"><TideMark verdict={feedback.grade.verdict} /><strong>
        {feedback.grade.verdict === 'correct' ? t('verdictCorrect')
          : feedback.grade.verdict === 'almost' && feedback.grade.code === 'WRONG_DIACRITICS' ? t('verdictAlmostDiacritics')
          : feedback.grade.verdict === 'almost' ? t('verdictAlmostTypo')
          : t('verdictIncorrect')}
      </strong></p>
      {card.answerAudioUrl && (
        <button type="button" className="recall-audio-btn"
          aria-label={player('listen')}
          aria-pressed={playingUrl === card.answerAudioUrl}
          onClick={() => onToggleAudio(card.answerAudioUrl)}>
          <VolumeIcon width={18} height={18} />
        </button>
      )}
    </div>
    {feedback.grade.verdict !== 'correct' && <>
      <p><span>{player('correctAnswer')}: </span><strong lang={card.answerLang}>{card.answer}</strong></p>
      {feedback.grade.diff.length > 0 && <p className="small muted">
        {t('diffLabel')}:{' '}
        <span className="recall-diff" lang={card.answerLang}>
          <DiffSegments segments={feedback.grade.diff} />
        </span>
      </p>}
    </>}
    {feedback.requeued && <p className="small muted">{t('requeueNote')}</p>}
    {showRescueDrawer && (
      <InlineMnemonicRescue key={feedback.cardId} conceptId={card.conceptId} userId={userId} mnemonic={mnemonic} />
    )}
  </div>;
}

export function RecallReportView({
  report,
  savedBest,
  headingRef,
  onRestart,
  onRetestBreakthroughs,
}: {
  report: RecallCalibrationReport;
  savedBest: { best: RecallPersonalBest; isNewBest: boolean } | null;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onRestart: () => void;
  onRetestBreakthroughs: (conceptIds: readonly string[]) => void;
}) {
  const t = useTranslations('recall');
  const format = useFormatter();

  return <section className="panel stack-large">
    <div className="between">
      <div className="stack">
        <h2 ref={headingRef} tabIndex={-1}>{t('reportTitle')}</h2>
        {savedBest?.isNewBest && <p className="chip w-fit">{t('newBest')}</p>}
      </div>
      {savedBest && (
        <span className="chip mono-value">
          {t('bestScore', { percent: Math.round(savedBest.best.bestAccuracy * 100) })}
        </span>
      )}
    </div>
    <dl className="score-grid">
      <div>
        <dt>{t('accuracy')}</dt>
        <dd><strong className="mono-value">{format.number(report.accuracy, { style: 'percent' })}</strong></dd>
      </div>
      <div>
        <dt>{t('sureHits')}</dt>
        <dd><strong className="mono-value">{report.sureHits}</strong></dd>
      </div>
      <div>
        <dt>{t('breakthroughs')}</dt>
        <dd><strong className="mono-value">{report.breakthroughsCaught}</strong></dd>
      </div>
    </dl>
    {report.unassistedRecoveries > 0 && (
      <p className="small muted mono-value">{t('recovered')}: <strong>{report.unassistedRecoveries}</strong></p>
    )}
    <div className="line">
      <Button type="button" onClick={onRestart}>{t('again')}</Button>
      {report.breakthroughConceptIds.length > 0 && (
        <Button type="button" variant="secondary" onClick={() => onRetestBreakthroughs(report.breakthroughConceptIds)}>
          {t('retestBreakthroughs')}
        </Button>
      )}
      <Button asChild variant="plain"><Link href="/words" prefetch={false}>{t('addMnemonic')}</Link></Button>
    </div>
    <p className="small muted">{t('localNote')}</p>
  </section>;
}
