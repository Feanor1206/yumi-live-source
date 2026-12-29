'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { problemCode } from '@/features/errors';
import { Link, useRouter } from '@/i18n/navigation';
import { useCurrentUser } from '@/features/auth/hooks';
import { useStartSession } from '@/features/learn/hooks';
import { useWordStrengths, useReviewStats } from '@/features/study/hooks';
import { LoadError, Loading } from '@/components/status';
import { Button } from '@/components/ui/button';
import { NotebookHeading } from './notebook-heading';
import { FsrsForecastCard } from './fsrs-forecast-card';

export function ReviewPage() {
  const t = useTranslations('study');
  const common = useTranslations('common');
  const mistakes = useTranslations('mistakes');
  const format = useFormatter();
  const user = useCurrentUser();
  const course = user.data?.active_course_id ?? null;
  const stats = useReviewStats(course);
  const learnedWords = useWordStrengths(course);
  const start = useStartSession();
  const router = useRouter();
  const nothingDue = problemCode(start.error) === 'NOTHING_TO_REVIEW';

  function begin(kind: 'review' | 'practice') {
    if (!course) return;
    start.mutate({ course_id: course, kind }, {
      onSuccess: (session) => router.push(`/session/${session.session_id}`),
      onError: (error) => {
        if (problemCode(error) === 'NOTHING_TO_REVIEW') void stats.refetch();
      },
    });
  }

  return <section className="stack-large">
    <NotebookHeading title={common('review')} detail={t('reviewIntro')} scene="return">
      {course && <Button asChild variant="secondary"><Link href="/review/mistakes">{mistakes('title')}</Link></Button>}
    </NotebookHeading>
    {!course ? <Link href="/onboarding" className="text-link action-link">{t('chooseCourse')}</Link>
      : stats.isError ? <LoadError retry={() => void stats.refetch()} /> : !stats.data ? <Loading /> : <>
        <dl className="score-grid">
          <div><dt>{t('dueNow')}</dt><dd><strong className="mono-value">{stats.data.due_now}</strong></dd></div>
          <div><dt>{t('dueToday')}</dt><dd><strong className="mono-value">{stats.data.due_today}</strong></dd></div>
          <div><dt>{t('learned')}</dt><dd><strong className="mono-value">{stats.data.learned}</strong></dd></div>
        </dl>
        <dl className="review-secondary-stats">
          <div><dt>{t('mature')}</dt><dd><strong className="mono-value">{format.number(stats.data.mature)}</strong></dd></div>
          <div>
            <dt>{t('retention7d')}</dt>
            <dd>
              {stats.data.retention_7d !== null ? (
                <strong className="mono-value">
                  {format.number(stats.data.retention_7d, { style: 'percent' })}
                </strong>
              ) : (
                <>
                  <strong className="mono-value" aria-label={t('retentionNeedsMore')}>—</strong>
                  <span className="small muted review-stat-caption">{t('retentionNeedsMore')}</span>
                </>
              )}
            </dd>
          </div>
        </dl>
        <div className="panel stack review-action-card">
          {!(start.isError && nothingDue) && (
            <p className="review-action-summary muted">
              {stats.data.due_now > 0
                ? t('reviewReady', { count: stats.data.due_now })
                : t('nothingDue')}
            </p>
          )}
          <div className="line">
            <Button disabled={!stats.data.due_now || start.isPending} onClick={() => begin('review')}>{t('startReview')}</Button>
            <Button variant="secondary" disabled={!stats.data.learned || start.isPending} onClick={() => begin('practice')}>{t('practice')}</Button>
          </div>
          {start.isError && (
            nothingDue
              ? <p role="alert" className="alert small">{t('nothingDue')}</p>
              : <LoadError />
          )}
        </div>
        <FsrsForecastCard words={learnedWords} userId={user.data?.id} />
        <div className="panel between">
          <div className="stack">
            <h2>{t('recallSprintCta')}</h2>
            <p className="small muted">{t('recallSprintNote')}</p>
          </div>
          <Button asChild variant="secondary"><Link href="/play/recall" prefetch={false}>{t('startSprintCta')}</Link></Button>
        </div>
      </>}
  </section>;
}
