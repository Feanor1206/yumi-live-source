'use client';

import { useTranslations } from 'next-intl';
import { localized, type CoursePath } from '@/features/learn/hooks';
import { Link } from '@/i18n/navigation';
import type { JourneyLesson } from './island-journey-map';

export function CurriculumGrid({
  courseTitle,
  units,
  lessons,
  activeUnitId,
  locale,
  dailyXp,
}: {
  courseTitle: CoursePath['course']['title'];
  units: CoursePath['units'];
  lessons: readonly JourneyLesson[];
  activeUnitId: string | null;
  locale: string;
  dailyXp?: { today: number; goal: number };
}) {
  const t = useTranslations('learn');
  const byUnit = new Map<string, JourneyLesson[]>();
  for (const entry of lessons) {
    const group = byUnit.get(entry.unit.id);
    if (group) group.push(entry);
    else byUnit.set(entry.unit.id, [entry]);
  }

  return (
    <section id="course-lessons" tabIndex={-1} className="yumi-curriculum" aria-labelledby="course-lessons-heading">
      <div className="yumi-curriculum-head">
        <div>
          <p className="yumi-curriculum-eyebrow">{t('allLessons')}</p>
          <h2 id="course-lessons-heading" className="yumi-section-title">{localized(courseTitle, locale)}</h2>
        </div>
        <div className="line">
          {dailyXp && (
            <span className="chip mono-value">{dailyXp.today}/{dailyXp.goal} XP</span>
          )}
          {process.env.NEXT_PUBLIC_API_MOCK === 'true' && (
            <Link className="text-link action-link small" href="/curriculum" prefetch={false}>
              {locale === 'vi' ? 'Luyện theo chủ đề' : 'Topic practice'}
            </Link>
          )}
          <Link className="text-link action-link small" href="/onboarding" prefetch={false}>{t('changeCourse')}</Link>
        </div>
      </div>

      {!lessons.length && <p className="panel muted">{t('noLessons')}</p>}

      <div className="yumi-units-grid">
        {units.map((unit) => {
          const group = byUnit.get(unit.id) ?? [];
          const locked = group.length > 0 && group.every((entry) => entry.state === 'locked');
          const before = locked
            ? lessons.findLast((entry) => entry.number < group[0].number && entry.state !== 'done')
            : undefined;
          return (
            <section
              key={unit.id}
              aria-labelledby={`unit-heading-${unit.id}`}
              className={unit.id === activeUnitId ? 'yumi-card yumi-unit-card yumi-unit-card-active' : 'yumi-card yumi-unit-card'}
            >
              <div className="unit-heading stack">
                <p className="small muted">{t('unit', { number: unit.position })}</p>
                <h3 id={`unit-heading-${unit.id}`}>{localized(unit.title, locale)}</h3>
                {unit.description && <p className="small muted">{localized(unit.description, locale)}</p>}
                {before && (
                  <p className="small muted" data-unit-prerequisite={before.number}>
                    {locale === 'vi' ? 'Mở sau khi hoàn thành bài ' : 'Unlocks after completing lesson '}
                    {String(before.number).padStart(2, '0')}: {localized(before.lesson.title, locale)}
                  </p>
                )}
              </div>
              <ul className="stack">
                {group.map(({ lesson, state, number }) => {
                  const content = (
                    <>
                      <span>
                        <strong>{localized(lesson.title, locale)}</strong>
                        <br />
                        <span className="small muted">
                          {t('lessonNumber', { number: String(number).padStart(2, '0') })} · {t('items', { count: lesson.concept_count })}
                        </span>
                      </span>
                      <span className={state === 'locked' ? 'yumi-badge-locked' : state === 'done' ? 'yumi-badge-done' : 'yumi-badge-open'}>
                        {t(state)}
                      </span>
                    </>
                  );
                  return (
                    <li key={lesson.id} data-lesson-row={number}>
                      {state === 'locked' ? (
                        <div className="lesson-card lesson-locked">{content}</div>
                      ) : (
                        <Link className="lesson-card" href={`/lesson/${lesson.id}`} prefetch={false}>{content}</Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </section>
  );
}
