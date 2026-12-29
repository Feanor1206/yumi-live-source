'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { SampleWordEntry } from '@/features/content/samples';
import { buildWeekDays } from '@/features/learn/hooks';
import { Link } from '@/i18n/navigation';
import { ArrowRightIcon, CheckIcon, FlameIcon, HibiscusIcon } from '@/components/ui/icons';
import { DailyQuestsCard } from './daily-quests-card';
import { WordOfDayCard } from './word-of-day';

export function DashboardSidebar({
  streakCount,
  streakExtendedToday,
  todayIso,
  historyItems,
  featuredLessonId,
  targetLang,
  locale,
  fallbackWord,
  userId,
  xpToday = 0,
  dailyGoalXp = 20,
}: {
  streakCount: number;
  streakExtendedToday: boolean;
  todayIso: string;
  historyItems: ReadonlyArray<{ day: string; xp: number; goal_met: boolean }> | undefined;
  featuredLessonId?: string;
  targetLang: string;
  locale: string;
  fallbackWord?: SampleWordEntry;
  userId?: string | null;
  xpToday?: number;
  dailyGoalXp?: number;
}) {
  const t = useTranslations('learn');
  const weekLabels = t('weekdays').split(',');
  const weekDays = buildWeekDays(weekLabels, todayIso, historyItems, streakExtendedToday);
  const streakCardRef = useRef<HTMLElement>(null);
  const [streakInView, setStreakInView] = useState(true);

  useEffect(() => {
    const node = streakCardRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setStreakInView(entry.isIntersecting),
      { threshold: 0.05 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <aside className="yumi-right-col" aria-label={t('path')}>
      <section
        ref={streakCardRef}
        className="yumi-card yumi-streak-card"
        data-in-view={streakInView ? 'true' : 'false'}
        aria-labelledby="streak-heading"
      >
        <div className="yumi-streak-top">
          <FlameIcon className="yumi-streak-flame" />
          <div className="yumi-streak-copy">
            <h2 id="streak-heading" className="yumi-streak-title mono-value">
              {streakCount ? t('streakDays', { count: streakCount }) : t('streakEmpty')}
            </h2>
            <p className="yumi-streak-sub">
              {t(streakExtendedToday ? 'streakToday' : streakCount ? 'streakKeepGoing' : 'streakStart')}
            </p>
          </div>
          <HibiscusIcon className="yumi-streak-flower" />
        </div>
        <div className="yumi-week-strip">
          {weekDays.map((day) => (
            <div key={day.date} className="yumi-week-day">
              <span className="yumi-week-label" aria-hidden="true">{day.label}</span>
              <span
                role="img"
                className={
                  day.completed
                    ? 'yumi-day-dot yumi-day-done'
                    : day.isToday
                      ? 'yumi-day-dot yumi-day-today'
                      : 'yumi-day-dot'
                }
                aria-label={`${day.label}, ${t(day.completed ? 'dayLearned' : 'dayPending')}`}
                aria-current={day.isToday ? 'date' : undefined}
              >
                {day.completed && <CheckIcon className="yumi-day-check" />}
              </span>
            </div>
          ))}
        </div>
      </section>

      <DailyQuestsCard
        userId={userId}
        todayIso={todayIso}
        xpToday={xpToday}
        dailyGoalXp={dailyGoalXp}
      />

      <WordOfDayCard
        lessonId={featuredLessonId}
        locale={locale}
        targetLang={targetLang}
        fallback={fallbackWord}
      />

      <Link href="/dictionary" prefetch={false} className="yumi-explore-card">
        <Image
          src="/images/explore-vanuatu.jpg"
          alt=""
          aria-hidden="true"
          fill
          sizes="280px"
          unoptimized
          className="yumi-explore-bg"
        />
        <div className="yumi-explore-scrim" aria-hidden="true" />
        <div className="yumi-explore-body">
          <div>
            <h2 className="yumi-explore-title">{t('exploreTitle')}</h2>
            <p className="yumi-explore-sub">{t('exploreSubtitle')}</p>
          </div>
          <span className="yumi-explore-arrow" aria-hidden="true">
            <ArrowRightIcon className="yumi-explore-arrow-icon" />
          </span>
        </div>
      </Link>
    </aside>
  );
}
