'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useCurrentUser } from '@/features/auth/hooks';
import { localized, useLearningPath } from '@/features/learn/hooks';
import { completedLessonIds, lessonStates, unitProgress } from '@/features/learn/unlocks';
import { Link } from '@/i18n/navigation';
import { LoadError, Loading } from '@/components/status';
import { Button } from '@/components/ui/button';
import { ArrowLeftIcon, CompassIcon } from '@/components/ui/icons';
import { ProgressBar } from '@/components/ui/progress-bar';
import { YumiArtHeader, YumiProp } from '@/components/yumi/art';

export function PassportPage() {
  const t = useTranslations('passport');
  const player = useTranslations('player');
  const study = useTranslations('study');
  const locale = useLocale();
  const { data: user } = useCurrentUser();
  const courseId = user?.active_course_id ?? null;
  // Session may finish before Progress records the lesson, including after a full reload.
  const [refreshUntil] = useState(() => Date.now() + 8_000);
  const { path, completions } = useLearningPath(courseId, refreshUntil);

  if (!courseId) return <section className="stack-large">
    <YumiArtHeader title={t('title')} detail={t('instructions')} motif="trail" />
    <Link href="/onboarding" className="text-link action-link">{study('chooseCourse')}</Link>
  </section>;
  if (path.isError || completions.isError) return <LoadError error={path.error ?? completions.error} retry={() => {
    void path.refetch();
    void completions.refetch();
  }} />;
  if (!path.data || !completions.data) return <Loading variant="cards" />;

  const { course, units } = path.data;
  const states = lessonStates(units, completedLessonIds(completions.data));
  const stamps = [...units].sort((a, b) => a.position - b.position)
    .filter(({ lessons }) => lessons.length > 0).map((unit) => ({ unit, ...unitProgress(unit, states) }));
  const earned = stamps.filter(({ allDone }) => allDone).length;

  return <section className="yumi-passport stack-large">
    <div>
      <Link href="/learn" className="text-link action-link passport-back-link">
        <ArrowLeftIcon className="passport-back-icon" />
        <span>{player('backToPath')}</span>
      </Link>
    </div>
    <YumiArtHeader title={t('title')} detail={t('instructions')} motif="trail" beat={earned || undefined}>
      <p className="small">{localized(course.title, locale)}</p>
      <strong className="mono-value" aria-live="polite">{t('stamps', { earned, total: stamps.length })}</strong>
    </YumiArtHeader>
    {stamps.length ? <ol className="passport-stamps">
      {stamps.map(({ unit, allDone, done, total, nextLessonId, locked }) => {
        const name = localized(unit.title, locale);
        const statusKey = allDone ? 'earned' : locked ? 'locked' : 'open';
        const badgeClass = allDone ? 'yumi-badge-done' : locked ? 'yumi-badge-locked' : 'yumi-badge-open';
        const progressLabel = t('lessons', { done, total });
        return <li key={unit.id} className="panel passport-stop stack" data-earned={allDone}>
          <div className="passport-stop-head">
            <span className="passport-stamp" aria-hidden="true">{allDone ? <YumiProp prop="stamp" /> : <CompassIcon />}</span>
            <div className="passport-stop-copy">
              <div className="passport-stop-title-row">
                <h2>{name}</h2>
                <span className={badgeClass}>{t(statusKey)}</span>
              </div>
              <p className="small muted mono-value">{progressLabel}</p>
            </div>
          </div>
          <ProgressBar value={done} max={total || 1} aria-label={`${name}: ${progressLabel}`} />
          {allDone && unit.description && <p>{localized(unit.description, locale)}</p>}
          {nextLessonId && <div><Button asChild variant="secondary">
            <Link href={'/lesson/' + nextLessonId} aria-label={t('continueUnit', { name })}>{t('continue')}</Link>
          </Button></div>}
        </li>;
      })}
    </ol> : <p className="panel muted">{t('empty')}</p>}
  </section>;
}
