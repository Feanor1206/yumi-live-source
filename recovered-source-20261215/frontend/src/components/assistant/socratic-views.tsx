'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { VolumeIcon } from '@/components/ui/icons';
import type { SocraticHint, SocraticItem, SocraticReport } from '@/features/assistant/socratic';
import { Link } from '@/i18n/navigation';

export function SocraticHintBox({ hint, item, resolved, playingUrl, onToggleAudio, onChoose }: {
  hint: SocraticHint;
  item: SocraticItem;
  resolved: boolean;
  playingUrl: string | null;
  onToggleAudio: (url?: string) => void;
  onChoose: (choice: string) => void;
}) {
  const t = useTranslations('assistant');
  if (hint.level === 0) return null;

  return <div className="assistant-hint-ladder stack">
    <p className="small muted">
      <strong>
        {hint.level === 1 ? t('quizHintLevel1')
          : hint.level === 2 ? t('quizHintLevel2')
          : hint.level === 3 ? t('quizHintLevel3')
          : t('quizHintLevel4')}
      </strong>
    </p>
    {hint.level === 1 && (hint.kind === 'morpheme' && hint.partMeanings?.length
      ? <p>{hint.partMeanings.join(' + ')}</p>
      : <p className="mono-value">{t('quizWordStructure', { words: hint.wordCount, letters: hint.letterCounts.join(' + ') })}</p>)}
    {hint.level === 2 && <div className="between">
      <p className="assistant-hint-mask" lang={item.answerLang}>{hint.masked}</p>
      {hint.audioUrl && <button type="button" className="assistant-audio-btn"
        aria-label={t(playingUrl === hint.audioUrl ? 'stopAudio' : 'playAudio')}
        aria-pressed={playingUrl === hint.audioUrl}
        onClick={() => onToggleAudio(hint.audioUrl)}>
        <VolumeIcon width={18} height={18} />
      </button>}
    </div>}
    {hint.level === 3 && !resolved && <div className="stack">
      {hint.choices.map((choice) => <button key={choice} type="button" className="choice"
        onClick={() => onChoose(choice)}>
        <span lang={item.answerLang}>{choice}</span>
      </button>)}
    </div>}
    {hint.level === 4 && <div className="stack">
      <p><strong lang={item.answerLang}>{hint.answer}</strong></p>
      {hint.acceptedVariants.length > 0 && (
        <p className="small muted">{t('acceptedVariants', { variants: hint.acceptedVariants.join(', ') })}</p>
      )}
      {hint.parts && hint.parts.length > 0 && <dl className="assistant-parts">
        {hint.parts.map((part) => <div key={part.word}>
          <dt lang="bi">{part.word}</dt>
          <dd>{part.meaning}</dd>
        </div>)}
      </dl>}
      {hint.explanation && <p className="small muted">{hint.explanation}</p>}
      {hint.sourceUrl && (
        <p><a className="text-link small" href={hint.sourceUrl} target="_blank" rel="noopener noreferrer">{t('compoundSource')}</a></p>
      )}
    </div>}
  </div>;
}

export function SocraticSummaryView({ summary, onRestart, onNavigate }: {
  summary: SocraticReport;
  onRestart: () => void;
  onNavigate?: () => void;
}) {
  const t = useTranslations('assistant');
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  return <section className="panel stack-large">
    <div className="stack">
      <h2 ref={headingRef} tabIndex={-1}>{t('quizSummaryTitle')}</h2>
      <p className="small muted">{t('quizLocalNote')}</p>
    </div>
    <dl className="score-grid">
      <div><dt>{t('quizIndependent')}</dt><dd><strong className="mono-value">{summary.independent}</strong></dd></div>
      <div><dt>{t('quizScaffolded')}</dt><dd><strong className="mono-value">{summary.scaffolded}</strong></dd></div>
      <div><dt>{t('quizRevealed')}</dt><dd><strong className="mono-value">{summary.revealed}</strong></dd></div>
    </dl>
    <div className="line">
      <Button type="button" onClick={onRestart}>{t('quizRestart')}</Button>
      <Button asChild variant="secondary">
        <Link href="/review" prefetch={false} onClick={onNavigate}>{t('quizOpenReview')}</Link>
      </Button>
    </div>
  </section>;
}
