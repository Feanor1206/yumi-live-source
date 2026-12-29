'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import type { User } from '@/features/auth/hooks';
import { useCurrentUser, useUpdateProfile } from '@/features/auth/hooks';
import { dailyGoalOptions, localized, useCourses, type Course } from '@/features/learn/hooks';
import { useRouter } from '@/i18n/navigation';
import { LoadError, Loading } from '@/components/status';
import { Button } from '@/components/ui/button';
import { YumiArtHeader } from '@/components/yumi/art';

function OnboardingForm({ user, courses, onCourseChange }: { user: User; courses: Course[]; onCourseChange: (id: string) => void }) {
  const locale = useLocale();
  const t = useTranslations('learn');
  const common = useTranslations('common');
  const router = useRouter();
  const update = useUpdateProfile();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const goal = dailyGoalOptions.find((xp) => String(xp) === fields.get('goal'));
    const course = courses.find((item) => item.id === fields.get('course'));
    const timezone = String(fields.get('timezone') ?? '').trim();
    if (course && goal && timezone) {
      update.mutate({ active_course_id: course.id, daily_goal_xp: goal, timezone }, { onSuccess: () => router.replace('/learn') });
    }
  }

  return <form className="panel stack" onSubmit={submit}>
    <label className="field">
      <span>{t('course')}</span>
      <select className="control" name="course" defaultValue={courses.some((course) => course.id === user.active_course_id) ? user.active_course_id ?? '' : courses[0]?.id}
        onChange={(event) => onCourseChange(event.currentTarget.value)} required>
        {courses.map((course) => <option value={course.id} key={course.id}>{localized(course.title, locale)}</option>)}
      </select>
    </label>
    <label className="field"><span>{t('goal')}</span>
      <select className="control" name="goal" defaultValue={user.daily_goal_xp}>
        {dailyGoalOptions.map((xp) => <option value={xp} key={xp}>{t('goalOption', { xp })}</option>)}
      </select>
    </label>
    <label className="field"><span>{t('timezone')}</span><input className="control" name="timezone" defaultValue={user.timezone} maxLength={64} required /></label>
    {update.isError && <LoadError error={update.error} />}
    <div><Button type="submit" disabled={update.isPending}>{update.isPending ? common('saving') : common('continue')}</Button></div>
  </form>;
}

export function Onboarding() {
  const courses = useCourses();
  const user = useCurrentUser();
  const t = useTranslations('learn');
  const [pickedCourse, setPickedCourse] = useState<string>();

  return <section className="narrow stack-large">
    <YumiArtHeader title={t('onboarding')} detail={t('onboardingIntro')} motif="trail" beat={pickedCourse} />
    {courses.isError ? <LoadError error={courses.error} retry={() => void courses.refetch()} /> : !courses.data || !user.data ? <Loading />
      : courses.data.length ? <OnboardingForm user={user.data} courses={courses.data} onCourseChange={setPickedCourse} /> : <p className="panel muted">{t('noCourse')}</p>}
  </section>;
}
