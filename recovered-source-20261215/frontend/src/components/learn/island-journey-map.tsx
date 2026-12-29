'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { localized, type CoursePath } from '@/features/learn/hooks';
import type { LessonMilestone } from '@/features/learn/lesson-milestone';
import { Link } from '@/i18n/navigation';
import { ArrowRightIcon, CheckIcon, LockIcon, PinIcon } from '@/components/ui/icons';
import styles from './island-journey-map.module.css';

export type JourneyLesson = {
  unit: CoursePath['units'][number];
  lesson: CoursePath['units'][number]['lessons'][number];
  state: 'done' | 'available' | 'locked';
  number: number;
};

export function IslandJourneyMap({ lessons, percentComplete, locale, takeMilestone }: {
  lessons: readonly JourneyLesson[];
  percentComplete: number;
  locale: string;
  takeMilestone?: () => LessonMilestone | null;
}) {
  const t = useTranslations('learn');
  const passport = useTranslations('passport');
  const scrollRef = useRef<HTMLDivElement>(null);
  const current = lessons.find((entry) => entry.state === 'available')?.lesson.id;

  const [earned, setEarned] = useState<LessonMilestone | null>(null);
  const [signal, setSignal] = useState<LessonMilestone | null>(null);

  // Consume the receipt on this visit, even if the user prefers no motion.
  // A normal mount, optimistic UI or merely seeing a completed lesson cannot earn one.
  useEffect(() => {
    if (!takeMilestone) return;
    const frame = requestAnimationFrame(() => {
      const event = takeMilestone();
      if (event && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) setEarned(event);
    });
    return () => cancelAnimationFrame(frame);
  }, [takeMilestone]);

  useEffect(() => {
    const viewport = scrollRef.current;
    if (!earned || !viewport || typeof IntersectionObserver === 'undefined') return;
    let cleanup: ReturnType<typeof setTimeout>;
    let played = false;
    const observer = new IntersectionObserver(([entry]) => {
      if (played || !entry.isIntersecting || entry.intersectionRatio < .45) return;
      played = true;
      observer.disconnect();
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) setSignal(earned);
      cleanup = setTimeout(() => { setSignal(null); setEarned(null); }, 1850);
    }, { threshold: .45 });
    observer.observe(viewport);
    return () => { observer.disconnect(); clearTimeout(cleanup); };
  }, [earned]);

  // On a long course, reveal the next lesson horizontally without scrolling the page.
  useEffect(() => {
    const viewport = scrollRef.current;
    const next = viewport?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!viewport || !next || viewport.scrollWidth <= viewport.clientWidth) return;
    const bounds = viewport.getBoundingClientRect();
    const target = next.getBoundingClientRect();
    if (target.left < bounds.left || target.right > bounds.right) {
      viewport.scrollLeft += target.left - bounds.left + (target.width - bounds.width) / 2;
    }
  }, [current, lessons.length]);

  if (!lessons.length) return null;

  const segment = 1000 / lessons.length;
  const from = signal ? lessons.findIndex(({ lesson, state }) => lesson.id === signal.lesson && state === 'done') : -1;
  const to = lessons[from + 1];
  const crossed = from >= 0 && to?.state === 'available' && to.lesson.id === signal?.next;
  const trail = Array.from({ length: lessons.length - 1 }, (_, i) =>
    `q ${segment / 2} ${i % 2 ? 11 : -11} ${segment} 0`,
  ).join(' ');

  return (
    <section className={`yumi-journey-section ${styles.section}`} aria-labelledby="island-journey-heading">
      <div className="yumi-journey-head">
        <h2 id="island-journey-heading" className="yumi-section-title">{t('islandJourney')}</h2>
        <div className="yumi-journey-actions">
          <div className="yumi-journey-progress">
            <span className="yumi-journey-meta mono-value">{t('percentComplete', { percent: percentComplete })}</span>
            <span className="yumi-progress-track" aria-hidden="true">
              <span className="yumi-progress-fill"
                style={{ transform: `scaleX(${Math.max(0, Math.min(1, percentComplete / 100))})` }} />
            </span>
          </div>
          <Link href="/learn/passport" prefetch={false} className="yumi-passport-link">{passport('title')}</Link>
        </div>
      </div>
      <div className={`yumi-map-frame ${styles.frame}`}>
        <div className={styles.panorama} aria-hidden="true">
          <Image src="/images/island-archipelago.jpg" alt="" fill unoptimized
            sizes="(max-width: 860px) 100vw, 60vw" className="yumi-map-bg" />
        </div>
        <div className="yumi-map-scroll" ref={scrollRef} role="region" aria-label={t('islandJourney')} tabIndex={0}>
          <div className={`yumi-map-canvas ${styles.canvas}`}
            style={{ minWidth: lessons.length > 3 ? `${lessons.length * 8.5}rem` : 0 }}>
            {trail && (
              <svg className="yumi-map-trail" viewBox="0 0 1000 120" preserveAspectRatio="none" aria-hidden="true">
                {crossed && (
                  <path className={styles.crossing} data-route-signal={`${from + 1}-${from + 2}`}
                    d={`M ${segment * (from + .5)} 23 q ${segment / 2} ${from % 2 ? 11 : -11} ${segment} 0`}
                    pathLength="1" fill="none" stroke="#b44e27" strokeWidth="4" strokeLinecap="round" />
                )}
                <path d={`M ${segment / 2} 23 ${trail}`} fill="none" stroke="#2c756d" strokeWidth="2"
                  strokeDasharray="3 7" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              </svg>
            )}
            <div className={`yumi-map-stops ${styles.stops}`}
              style={{ gridTemplateColumns: `repeat(${lessons.length}, minmax(0, 1fr))` }}>
              {lessons.map(({ unit, lesson, state, number }) => {
                const label = t('lessonNumber', { number: String(number).padStart(2, '0') });
                const title = localized(lesson.title, locale);
                const Icon = state === 'locked' ? LockIcon : state === 'done' ? CheckIcon : PinIcon;
                const pin = (
                  <>
                    <span className={styles.marker} data-lesson-marker=""><Icon />{label}</span>
                    <span className={styles.tag}>
                      <strong>{title}</strong>
                      <span className={styles.meta}>
                        <span>{t('unit', { number: unit.position })}</span>
                        <span>{t(state)}{state === 'available' && <ArrowRightIcon />}</span>
                      </span>
                    </span>
                  </>
                );

                return state === 'locked' ? (
                  <button key={lesson.id} type="button" disabled className={styles.stop}
                    data-lesson-stop={number} data-state={state}>{pin}</button>
                ) : (
                  <Link key={lesson.id} className={styles.stop} data-lesson-stop={number} data-state={state}
                    href={`/lesson/${lesson.id}`} prefetch={false}
                    data-lesson-signal={from === number - 1 ? 'stamp' : crossed && number === from + 2 ? 'arrival' : undefined}
                    aria-current={state === 'available' ? 'step' : undefined}
                    onFocus={(event) => {
                      if (event.currentTarget.matches(':focus-visible')) {
                        event.currentTarget.scrollIntoView?.({ block: 'nearest', inline: 'center' });
                      }
                    }}>
                    {pin}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
