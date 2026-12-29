'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { VolumeIcon } from '@/components/ui/icons';
import type { CoachPlan } from '@/features/assistant/coach';
import type { SocraticSeed } from '@/features/assistant/socratic';
import type { AssistantReply, AssistantSource } from '@/features/assistant/types';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/routing';

export type CoachTurnReply = { status: 'coach'; plan: CoachPlan };
export type TurnReply = AssistantReply | CoachTurnReply;

function SourceList({ sources, onNavigate }: { sources: AssistantSource[]; onNavigate?: () => void }) {
  const t = useTranslations('assistant');
  if (!sources.length) return null;
  return <ul className="assistant-sources" aria-label={t('sources')}>
    {sources.map(({ id, title, href, external }) => <li key={id}>
      {external
        ? <a href={href} target="_blank" rel="noopener noreferrer" className="assistant-source-chip small">{title}</a>
        : <Link href={href} prefetch={false} className="assistant-source-chip small" onClick={onNavigate}>{title}</Link>}
    </li>)}
  </ul>;
}

export function ReplyCard({ reply, locale, playingUrl, onToggleAudio, onQuizSeed, onOpenCoach, onNavigate }: {
  reply: TurnReply;
  locale: AppLocale;
  playingUrl: string | null;
  onToggleAudio: (url: string) => void;
  onQuizSeed: (seed: SocraticSeed) => void;
  onOpenCoach: () => void;
  onNavigate?: () => void;
}) {
  const t = useTranslations('assistant');
  const common = useTranslations('common');
  const mistakes = useTranslations('mistakes');

  if (reply.status === 'coach') {
    const top = reply.plan.recommendations[0];
    return <div className="panel stack assistant-answer">
      <p><strong>{reply.plan.audience === 'signed_in' ? t('coachTitle') : t('coachGuestTitle')}</strong></p>
      {top && <p className="muted">
        {top.kind === 'due_rescue' ? t('coachPriorityDueTitle', { count: top.dueNow ?? 0 })
          : top.kind === 'mistake_pattern' ? t('coachPriorityMistakeTitle', { category: top.mistakeCategory ? mistakes(top.mistakeCategory) : mistakes('other') })
          : top.kind === 'skill_asymmetry' ? t('coachPriorityGapTitle', { gap: Math.round(top.asymmetryGapPp ?? 0) })
          : top.kind === 'weak_words' ? t('coachWeakWords')
          : top.kind === 'daily_goal' ? t('coachPriorityGoalTitle', { xp: top.remainingXp ?? 0 })
          : top.kind === 'all_caught_up' ? t('coachAllCaughtUpTitle')
          : t('coachGuestIntro')}
      </p>}
      <p className="assistant-mode">{t('coachMode')}</p>
      <div className="line">
        <Button type="button" variant="secondary" onClick={onOpenCoach}>{common('openCoach')}</Button>
      </div>
    </div>;
  }

  if (reply.status === 'compound') {
    const { match } = reply;
    return <div className="panel stack assistant-answer">
      <div className="between">
        <div>
          <strong lang="bi">{match.word}</strong>
          <span aria-hidden="true"> · </span>
          <span>{match.meaning}</span>
        </div>
        <Button type="button" variant="secondary" onClick={() => onQuizSeed({ kind: 'compound', match })}>
          {t('quizThisWord')}
        </Button>
      </div>
      <div className="stack">
        <p className="small muted">{t('compoundBreakdown')}</p>
        <dl className="assistant-parts">
          {match.parts.map((part) => <div key={part.word}>
            <dt lang="bi">{part.word}</dt>
            <dd>{part.meaning}</dd>
          </div>)}
        </dl>
        <p>{t('compoundMeaning')}{' · '}<strong>{match.meaning}</strong></p>
        <p className="small muted">{match.explanation}</p>
      </div>
      <p className="assistant-mode">{t('compoundMode')}</p>
      <SourceList sources={reply.sources} onNavigate={onNavigate} />
    </div>;
  }

  if (reply.status !== 'guide' && reply.status !== 'dictionary') {
    return <p className="panel assistant-answer">{t(reply.status)}</p>;
  }

  return <div className="panel stack assistant-answer">
    {reply.status === 'guide' ? <p>{reply.answer}</p> : <ul className="assistant-words">
      {reply.matches.map((match) => {
        const audioUrl = match.biAudioUrl ?? match.viAudioUrl;
        const isPlaying = Boolean(audioUrl && playingUrl === audioUrl);
        const variants = [...(match.biVariants ?? []), ...(match.viVariants ?? [])];
        return <li className="assistant-word-item" key={match.id}>
          <div className="assistant-word-main">
            <div className="assistant-word-text">
              <strong lang="bi">{match.bi}</strong>
              <span aria-hidden="true">·</span>
              <span lang="vi">{match.vi}</span>
              {locale === 'en' && match.en && <span lang="en" className="muted">({match.en})</span>}
            </div>
            <div className="line">
              {audioUrl && <button type="button" className="assistant-audio-btn"
                aria-label={t(isPlaying ? 'stopAudio' : 'playAudio')}
                aria-pressed={isPlaying}
                onClick={() => onToggleAudio(audioUrl)}>
                <VolumeIcon width={18} height={18} />
              </button>}
              <Button type="button" variant="secondary" onClick={() => onQuizSeed({ kind: 'dictionary', match })}>
                {t('quizThisWord')}
              </Button>
            </div>
          </div>
          {variants.length > 0 && <p className="small muted">{t('acceptedVariants', { variants: variants.join(', ') })}</p>}
          {match.linkedParts && match.linkedParts.length > 0 && <div className="stack">
            <p className="small muted">{t('sentenceParts')}</p>
            <dl className="assistant-parts">
              {match.linkedParts.map((part) => <div key={part.id}>
                <dt lang="bi">{part.bi}</dt>
                <dd lang="vi">{part.vi}</dd>
              </div>)}
            </dl>
          </div>}
        </li>;
      })}
    </ul>}
    <p className="assistant-mode">{t(reply.mode)}</p>
    <SourceList sources={reply.sources} onNavigate={onNavigate} />
  </div>;
}
