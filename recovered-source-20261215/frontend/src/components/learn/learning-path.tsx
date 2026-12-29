'use client';

import Image from 'next/image';
import { useCallback, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import type { SampleWordEntry } from '@/features/content/samples';
import { problemCode } from '@/features/errors';
import { useCurrentUser } from '@/features/auth/hooks';
import { courseCompletions, localized, useLearningPath, useProgressSummary, useStartSession } from '@/features/learn/hooks';
import { completedLessonIds, lessonStates } from '@/features/learn/unlocks';
import { takeLessonMilestone } from '@/features/learn/lesson-milestone';
import { lessonProgressSyncKey, progressConfirmsLesson, type LessonProgressSync } from '@/features/learn/progress-sync';
import { useReviewStats, useXpHistory } from '@/features/study/hooks';
import { Link, useRouter } from '@/i18n/navigation';
import { LoadError, Loading } from '@/components/status';
import { YumiScene } from '@/components/yumi/art';
import { ArrowRightIcon, BookOpenIcon, HibiscusIcon, TargetIcon } from '@/components/ui/icons';
import { CurriculumGrid } from './curriculum-grid';
import { DashboardSidebar } from './dashboard-sidebar';
import { IslandJourneyMap, type JourneyLesson } from './island-journey-map';
import { IslandPracticeDiscovery } from './island-practice-discovery';

import { QuickPractice } from './quick-practice';

type PracticeIsland = Readonly<{ slug: string; title: string; subtitle: string; href: string; asset: string }>;

export function LearningPath({ fallbackWord, practiceIslands = [] }: {
  fallbackWord?: SampleWordEntry;
  practiceIslands?: readonly PracticeIsland[];
}) {
  const user = useCurrentUser();
  const cache = useQueryClient();
  const activeCourse = user.data?.active_course_id ?? null;
  const { path, completions } = useLearningPath(activeCourse);
  const { data: progressSync } = useQuery<LessonProgressSync | null>({
    queryKey: lessonProgressSyncKey(user.data?.id ?? '', activeCourse ?? ''),
    queryFn: async () => null,
    enabled: false,
  });
  const summary = useProgressSummary(!!activeCourse);
  const stats = useReviewStats(activeCourse);
  const start = useStartSession();
  const history = useXpHistory();
  const locale = useLocale();
  const t = useTranslations('learn');
  const common = useTranslations('common');
  const study = useTranslations('study');
  const passport = useTranslations('passport');
  const router = useRouter();

  useEffect(() => {
    if (user.data && !activeCourse) router.replace('/onboarding');
  }, [activeCourse, router, user.data]);

  const takeMilestone = useCallback(() => {
    if (!user.data || !path.data || !completions.data || completions.isError || path.isError) return null;
    return takeLessonMilestone(cache, user.data, path.data, completions.data);
  }, [cache, user.data, path.data, path.isError, completions.data, completions.isError]);

  async function retryProgress() {
    if (!activeCourse) return;
    await cache.cancelQueries({ queryKey: courseCompletions(activeCourse).queryKey, exact: true });
    await Promise.all([completions.refetch(), stats.refetch()]);
  }

  if ((path.isError && !path.data) || (completions.isError && !completions.data)) {
    return (
      <div className="yumi-stage-notice">
        <LoadError error={path.error ?? completions.error} retry={() => { void path.refetch(); void retryProgress(); }} />
      </div>
    );
  }
  if (!path.data || !completions.data) {
    return <div className="yumi-stage-notice">
      {progressSync?.status === 'delayed'
        ? <div className="panel stack">
            <p role="status">{locale === 'vi' ? 'Chưa đồng bộ được tiến độ.' : 'Progress has not synced yet.'}</p>
            <button className="button button-secondary" type="button" onClick={() => void retryProgress()}>{common('retry')}</button>
          </div>
        : <Loading variant="dashboard" />}
    </div>;
  }

  const { course, units } = path.data;
  const states = lessonStates(units, completedLessonIds(completions.data));
  const waitingForProgress = progressSync && !progressConfirmsLesson(completions.data, progressSync);
  const sortedUnits = [...units].sort((left, right) => left.position - right.position);

  // One ordered snapshot feeds the map, Continue, Today and the full course list.
  const flatLessons: JourneyLesson[] = sortedUnits.flatMap((unit) =>
    [...unit.lessons]
      .sort((left, right) => left.position - right.position)
      .map((lesson) => ({ unit, lesson, state: states.get(lesson.id) ?? 'locked' })),
  ).map((entry, index) => ({ ...entry, number: index + 1 }));

  const totalLessons = flatLessons.length;
  const completedLessons = flatLessons.filter((entry) => entry.state === 'done').length;
  const percentComplete = totalLessons ? Math.round((completedLessons / totalLessons) * 100) : 0;

  const defaultEntry = flatLessons.find((entry) => entry.state === 'available')
    ?? flatLessons.findLast((entry) => entry.state === 'done')
    ?? null;
  const nextLesson = defaultEntry?.state === 'available' ? defaultEntry.lesson : null;
  const courseAction = nextLesson
    ? { href: `/lesson/${nextLesson.id}`, label: t('continueLearning') }
    : defaultEntry
      ? { href: '/learn/passport', label: passport('seeStamps') }
      : { href: '/onboarding', label: t('changeCourse') };
  const dueNow = stats.data?.due_now ?? 0;
  const pendingKind = start.isPending ? start.variables?.kind : undefined;
  const reviewError = start.isError && start.variables?.kind === 'review';
  const nothingDue = problemCode(start.error) === 'NOTHING_TO_REVIEW';

  const activeUnitId = defaultEntry?.unit.id ?? sortedUnits[0]?.id ?? null;
  const featuredEntry = defaultEntry;

  function beginPractice(kind: 'review' | 'practice') {
    start.mutate({ course_id: course.id, kind }, {
      onSuccess: (session) => router.push(`/session/${session.session_id}`),
      onError: (error) => {
        if (problemCode(error) === 'NOTHING_TO_REVIEW') void stats.refetch();
      },
    });
  }

  return (
    <div className="yumi-dashboard">
      <section className="yumi-hero" aria-labelledby="dashboard-hero-heading">
        <YumiScene motif="welcome" className="yumi-hero-art" eager />
        <div className="yumi-hero-content">
          <h1 id="dashboard-hero-heading" className="yumi-hero-title" lang="bi">
            {t('heroGreeting')}
          </h1>
          <p className="yumi-hero-sub" aria-live="polite">
            {dueNow > 0 ? t('heroDue', { count: dueNow })
              : nextLesson ? t('heroNext', { lesson: localized(nextLesson.title, locale) })
                : defaultEntry ? t('heroFinished') : t('noLessons')}
          </p>
          <div className="yumi-hero-actions">
            {dueNow > 0 && <button type="button" className="yumi-btn yumi-btn-primary" disabled={start.isPending} onClick={() => beginPractice('review')}>
              <TargetIcon className="yumi-btn-icon" />
              {pendingKind === 'review' ? common('loading') : t('reviewDue')}
            </button>}
            <Link href={courseAction.href} prefetch={false} className={`yumi-btn ${dueNow > 0 ? 'yumi-btn-secondary' : 'yumi-btn-primary'}`}>
              <span>{courseAction.label}</span>
              <ArrowRightIcon className="yumi-btn-icon" />
            </Link>
            {dueNow === 0 && <a href="#course-lessons" className="yumi-btn yumi-btn-secondary">
              <BookOpenIcon className="yumi-btn-icon" />
              <span>{t('allLessons')}</span>
            </a>}
          </div>
          {reviewError && <p role="alert" className="alert small">{nothingDue ? study('nothingDue') : common('error')}</p>}
        </div>
      </section>

      {waitingForProgress && <div className="panel line" data-lesson-progress-sync="">
        <span role="status">{progressSync.status === 'checking'
          ? (locale === 'vi' ? 'Đang xác nhận bài vừa hoàn thành…' : 'Confirming the lesson you just finished…')
          : (locale === 'vi' ? 'Tiến độ chưa đồng bộ. Bài tiếp theo sẽ mở khi có xác nhận.' : 'Progress has not synced yet. The next lesson opens once it is confirmed.')}</span>
        {progressSync.status === 'delayed' && <button className="button button-secondary" type="button"
          onClick={() => void retryProgress()}>
          {common('retry')}
        </button>}
      </div>}

      <div className="yumi-grid">
        <div className="yumi-main-col">
          <IslandJourneyMap key={JSON.stringify([user.data?.id, activeCourse])}
            lessons={flatLessons} percentComplete={percentComplete} locale={locale} takeMilestone={takeMilestone} />

          <div className="yumi-bottom-row">
            <section className="yumi-today-section" aria-labelledby="todays-lesson-heading">
              <h2 id="todays-lesson-heading" className="yumi-section-title">{t('todaysLesson')}</h2>
              {featuredEntry ? (
                <article className="yumi-card yumi-today-card">
                  <HibiscusIcon className="yumi-today-watermark" />
                  <div className="yumi-today-thumb" aria-hidden="true">
                    <Image
                      src="/images/today-lesson.jpg"
                      alt=""
                      fill
                      sizes="160px"
                      unoptimized
                      className="yumi-today-thumb-img"
                    />
                  </div>
                  <div className="yumi-today-info">
                    <div className="yumi-today-meta">
                      <span className="yumi-today-unit">{localized(featuredEntry.unit.title, locale)}</span>
                      <span className="yumi-today-badge">{t('lessonBadge', { number: String(featuredEntry.number).padStart(2, '0') })}</span>
                    </div>
                    <h3 className="yumi-today-title">{localized(featuredEntry.lesson.title, locale)}</h3>
                    <p className="yumi-today-sub">
                      {featuredEntry.unit.description
                        ? localized(featuredEntry.unit.description, locale)
                        : t('items', { count: featuredEntry.lesson.concept_count })}
                    </p>
                    <div className="yumi-today-cta">
                      <Link href={`/lesson/${featuredEntry.lesson.id}`} prefetch={false} className="yumi-btn yumi-btn-primary yumi-btn-sm">
                        <span>{t('start')}</span>
                        <ArrowRightIcon className="yumi-btn-icon" />
                      </Link>
                    </div>
                  </div>
                </article>
              ) : (
                <p className="yumi-card panel muted">{t('noLessons')}</p>
              )}
            </section>

            <QuickPractice learned={stats.data?.learned} pendingKind={pendingKind} dueNow={stats.data?.due_now}
              noPracticeItems={start.isError && start.variables?.kind === 'practice' && nothingDue}
              error={stats.isError || (start.isError && start.variables?.kind === 'practice' && !nothingDue)}
              onPractice={() => beginPractice('practice')} />
          </div>

          {practiceIslands.length > 0 && <IslandPracticeDiscovery islands={practiceIslands} locale={locale} />}
        </div>

        <DashboardSidebar
          streakCount={summary.data?.streak_current ?? 0}
          streakExtendedToday={summary.data?.streak_extended_today ?? false}
          todayIso={summary.data?.today ?? ''}
          historyItems={history.data}
          featuredLessonId={featuredEntry?.lesson.id}
          targetLang={course.target_lang}
          locale={locale}
          fallbackWord={fallbackWord}
          userId={user.data?.id}
          xpToday={summary.data?.xp_today ?? 0}
          dailyGoalXp={summary.data?.daily_goal_xp ?? 20}
        />
      </div>

      <CurriculumGrid
        courseTitle={course.title}
        units={sortedUnits}
        lessons={flatLessons}
        activeUnitId={activeUnitId}
        locale={locale}
        dailyXp={summary.data ? { today: summary.data.xp_today, goal: summary.data.daily_goal_xp } : undefined}
      />
    </div>
  );
}
