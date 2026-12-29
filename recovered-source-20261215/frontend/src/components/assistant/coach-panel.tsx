'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { Loading } from '@/components/status';
import { Button } from '@/components/ui/button';
import type { CoachActionLink, CoachPlan, CoachRecommendation } from '@/features/assistant/coach';
import type { SocraticDeckSource } from '@/features/assistant/socratic';
import { WEAK_SKILL_THRESHOLD } from '@/features/study/mastery';
import { Link } from '@/i18n/navigation';

function ActionButton({ action, label, variant = 'primary', onStartQuiz, preferredSource, onNavigate }: {
  action: CoachActionLink;
  label: string;
  variant?: 'primary' | 'secondary';
  onStartQuiz: (source: SocraticDeckSource) => void;
  preferredSource: SocraticDeckSource;
  onNavigate?: () => void;
}) {
  if (action.actionKind === 'quiz') {
    return <Button type="button" variant={variant} onClick={() => onStartQuiz(preferredSource)}>{label}</Button>;
  }
  return <Button asChild variant={variant}><Link href={action.href} prefetch={false} onClick={onNavigate}>{label}</Link></Button>;
}

function RecommendationCard({ recommendation, onStartQuiz, preferredSource, onNavigate }: {
  recommendation: CoachRecommendation;
  onStartQuiz: (source: SocraticDeckSource) => void;
  preferredSource: SocraticDeckSource;
  onNavigate?: () => void;
}) {
  const t = useTranslations('assistant');
  const common = useTranslations('common');
  const mistakes = useTranslations('mistakes');
  const play = useTranslations('play');

  function labelForAction(action: CoachActionLink) {
    switch (action.actionKind) {
      case 'review': return t('coachPriorityDueCta');
      case 'mistakes': return t('coachPriorityMistakeCta');
      case 'shadowing': return play('shadowingNav');
      case 'call': return play('callNav');
      case 'quiz': return t('coachStartQuiz');
      case 'learn': return t('coachPriorityGoalCta');
      case 'compounds': return t('compoundPractice');
      case 'dictionary': return common('dictionary');
      case 'recall': return play('recallNav');
      case 'cloze': return play('clozeNav');
      case 'register': return t('coachCreateAccount');
    }
  }

  let title = t('coachAllCaughtUpTitle');
  let body = t('coachAllCaughtUpBody');
  let primaryLabel = labelForAction(recommendation.primaryAction);

  switch (recommendation.kind) {
    case 'due_rescue':
      title = t('coachPriorityDueTitle', { count: recommendation.dueNow ?? 0 });
      body = t('coachPriorityDueBody');
      primaryLabel = t('coachPriorityDueCta');
      break;
    case 'mistake_pattern':
      title = t('coachPriorityMistakeTitle', {
        category: recommendation.mistakeCategory ? mistakes(recommendation.mistakeCategory) : mistakes('other'),
      });
      body = t(recommendation.mistakeStrategy ?? 'coachStrategyOther');
      break;
    case 'skill_asymmetry':
      title = t('coachPriorityGapTitle', { gap: Math.round(recommendation.asymmetryGapPp ?? 0) });
      body = t('coachPriorityGapBody', {
        recognize: Math.round((recommendation.recognizeAvg ?? 0) * 100),
        produce: Math.round((recommendation.produceAvg ?? 0) * 100),
      });
      primaryLabel = t('coachPriorityGapCta');
      break;
    case 'weak_words':
      title = t('coachWeakWords');
      body = t('coachStrategyWordChoice');
      primaryLabel = t('coachStartQuiz');
      break;
    case 'daily_goal':
      title = t('coachPriorityGoalTitle', { xp: recommendation.remainingXp ?? 0 });
      body = t('coachPriorityGoalBody');
      primaryLabel = t('coachPriorityGoalCta');
      break;
    case 'guest_starter':
      title = labelForAction(recommendation.primaryAction);
      body = t('coachGuestIntro');
      primaryLabel = labelForAction(recommendation.primaryAction);
      break;
    case 'all_caught_up':
      title = t('coachAllCaughtUpTitle');
      body = t('coachAllCaughtUpBody');
      break;
  }

  return <article className="panel assistant-coach-card" data-priority={recommendation.priority === 1 ? 'high' : 'normal'}>
    <h3>{title}</h3>
    <p className="muted">{body}</p>
    <div className="line">
      <ActionButton
        action={recommendation.primaryAction}
        label={primaryLabel}
        variant="primary"
        onStartQuiz={onStartQuiz}
        preferredSource={preferredSource}
        onNavigate={onNavigate}
      />
      {recommendation.secondaryAction && (
        <ActionButton
          action={recommendation.secondaryAction}
          label={labelForAction(recommendation.secondaryAction)}
          variant="secondary"
          onStartQuiz={onStartQuiz}
          preferredSource={preferredSource}
          onNavigate={onNavigate}
        />
      )}
    </div>
  </article>;
}

export function CoachPanel({ plan, isLoading, isSignedIn, onStartQuiz, onNavigate }: {
  plan: CoachPlan;
  isLoading: boolean;
  isSignedIn: boolean;
  onStartQuiz: (source: SocraticDeckSource) => void;
  onNavigate?: () => void;
}) {
  const t = useTranslations('assistant');
  const format = useFormatter();

  if (isLoading) return <Loading />;

  const { metrics } = plan;
  const remainingXp = Math.max(0, metrics.dailyGoalXp - metrics.xpToday);
  const preferredSource: SocraticDeckSource = plan.weakWords.length > 0 ? 'weak' : 'starter';

  return <div className="stack-large">
    <div className="panel stack">
      <h2>{isSignedIn ? t('coachTitle') : t('coachGuestTitle')}</h2>
      <p className="muted">{isSignedIn ? t('coachIntro') : t('coachGuestIntro')}</p>
      {!isSignedIn && <p className="small muted">{t('coachSignInNote')}</p>}
    </div>

    {isSignedIn && <>
      <dl className="score-grid">
        <div>
          <dt>{t('metricDue')}</dt>
          <dd><strong className="mono-value">{format.number(metrics.dueNow)}</strong></dd>
        </div>
        <div>
          <dt>{t('metricMistakes')}</dt>
          <dd><strong className="mono-value">{format.number(metrics.dominantMistakeCount)}</strong></dd>
        </div>
        <div>
          <dt>{t('metricGoal')}</dt>
          <dd><strong className="mono-value">
            {metrics.dailyGoalMet ? t('metricGoalDone') : t('metricGoalLeft', { xp: remainingXp })}
          </strong></dd>
        </div>
      </dl>
      {metrics.asymmetryGapPp !== null && metrics.asymmetryGapPp >= 15 && (
        <p className="chip mono-value w-fit">
          {t('metricProduceGap')}: {Math.round(metrics.asymmetryGapPp)}%
        </p>
      )}
    </>}

    <div className="stack">
      {plan.recommendations.map((rec) => (
        <RecommendationCard
          key={rec.id}
          recommendation={rec}
          onStartQuiz={onStartQuiz}
          preferredSource={preferredSource}
          onNavigate={onNavigate}
        />
      ))}
    </div>

    {plan.weakWords.length > 0 && <section className="panel stack">
      <div className="between">
        <h3>{t('coachWeakWords')}</h3>
        <Button type="button" variant="secondary" onClick={() => onStartQuiz('weak')}>{t('coachStartQuiz')}</Button>
      </div>
      <ul className="divide">
        {plan.weakWords.map((word) => {
          const weak = word.minRetrievability < WEAK_SKILL_THRESHOLD;
          return <li className="between" key={word.conceptId}>
            <div className="line">
              <strong lang="bi">{word.bi}</strong>
              <span className="muted" lang="vi">{word.vi}</span>
            </div>
            <span className={weak ? 'chip chip-weak mono-value' : 'chip mono-value'} data-strength={weak ? 'weak' : 'strong'}>
              {format.number(word.minRetrievability, { style: 'percent' })}
            </span>
          </li>;
        })}
      </ul>
    </section>}
  </div>;
}

export default CoachPanel;
