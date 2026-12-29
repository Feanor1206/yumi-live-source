'use client';

import { useTranslations } from 'next-intl';
import { weeklyGoal } from '@/features/contribute/weekly';
import { Link } from '@/i18n/navigation';
import { LoadError, Loading } from '@/components/status';
import { Button } from '@/components/ui/button';

export function WeeklyChallenge({ sent, retry }: { sent?: number; retry?: () => void }) {
  const t = useTranslations('contribution');
  const progress = sent === undefined ? undefined : Math.min(sent, weeklyGoal);

  return <section className="panel contribution-week stack" aria-labelledby="contribution-week-title">
    <div className="between">
      <h2 id="contribution-week-title">{t('weeklyTitle')}</h2>
      {progress === weeklyGoal && <span className="chip">{t('weeklyDone')}</span>}
    </div>
    <p>{t('weeklyGoal', { goal: weeklyGoal })}</p>
    {progress !== undefined ? <>
      <progress className="progress-meter" max={weeklyGoal} value={progress} aria-label={t('weeklyTitle')} />
      <p className="small muted mono-value" role="status">{t('weeklyProgress', { progress, goal: weeklyGoal })}</p>
    </> : retry ? <LoadError retry={retry} /> : <Loading />}
    <div className="line">
      <Button asChild><Link href="/contribute/translate">{t('translate')}</Link></Button>
      <Button asChild variant="secondary"><Link href="/contribute/record">{t('record')}</Link></Button>
      <Button asChild variant="plain"><Link href="/contribute/validate">{t('validate')}</Link></Button>
    </div>
  </section>;
}
