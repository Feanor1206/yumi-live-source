'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { cms, useAdminCourses, useCmsSave, type Course } from '@/features/admin/content';
import type { Role } from '@/features/admin/moderation';
import { canAuthorContent, publicationStatuses } from '@/features/admin/workflow';
import { useCurrentUser } from '@/features/auth/hooks';
import { localized } from '@/features/learn/hooks';
import { Button } from '@/components/ui/button';
import { LoadError, Loading } from '@/components/status';
import { CourseStructure } from './course-structure';
import { field, lang, LanguageSelect, LocalizedFields, localText, StatusSelect } from './fields';

function CourseForm({ course, roles, onSaved }: { course?: Course; roles: readonly Role[]; onSaved?: (course: Course) => void }) {
  const t = useTranslations('admin');
  const common = useTranslations('common');
  const locale = useLocale();
  const author = canAuthorContent(roles);
  const choices = course ? publicationStatuses(course.status, roles) : [];
  const canChangeStatus = choices.length > 1;
  const create = useCmsSave(cms.createCourse);
  const update = useCmsSave(cms.updateCourse);
  return <form className="stack" onSubmit={(event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const status = choices.find((choice) => choice === field(data, 'status'));
    if (!author) {
      if (course && status && status !== course.status) update.mutate({ id: course.id, body: { status } });
      return;
    }
    const title = localText(data, 'title');
    const description = localText(data, 'description');
    if (course) update.mutate({ id: course.id, body: { title, description, status } });
    else create.mutate({ title, description, slug: field(data, 'slug'), learner_lang: lang(data, 'learner_lang'), target_lang: lang(data, 'target_lang') }, { onSuccess: onSaved });
  }}>
    {!course && <><label className="field"><span>{t('slug')}</span><input className="control" name="slug" maxLength={40} minLength={3} pattern="[a-z0-9\-]+" required /></label>
      <div className="course-options"><LanguageSelect name="learner_lang" value="vi" label={t('sourceLanguage')} />
        <LanguageSelect name="target_lang" value="bi" label={t('targetLanguage')} /></div></>}
    {author ? <>
      <LocalizedFields name="title" label={t('name')} value={course?.title} />
      <LocalizedFields name="description" label={t('description')} value={course?.description} large />
    </> : course?.description && <p>{localized(course.description, locale)}</p>}
    {course && (canChangeStatus ? <StatusSelect key={course.status} value={course.status} choices={choices} />
      : <div><span className="chip">{t(course.status)}</span></div>)}
    {(create.isError || update.isError) && <LoadError />}{(create.isSuccess || update.isSuccess) && <p role="status">{t('saved')}</p>}
    {(author || canChangeStatus) && <div><Button type="submit" disabled={create.isPending || update.isPending}>{course ? common('save') : t('addCourse')}</Button></div>}
  </form>;
}

export function CoursesPage() {
  const t = useTranslations('admin');
  const locale = useLocale();
  const courses = useAdminCourses();
  const [id, setId] = useState('');
  const roles = useCurrentUser().data?.roles ?? [];
  const author = canAuthorContent(roles);
  const course = courses.data?.find((item) => item.id === id);
  return <div className="stack-large"><h1>{t('courses')}</h1>
    {courses.isError ? <LoadError retry={() => void courses.refetch()} /> : !courses.data ? <Loading /> : <label className="field"><span>{t('courses')}</span>
      <select className="control" value={id} onChange={(event) => setId(event.currentTarget.value)}><option value="">{t('select')}</option>
        {courses.data.map((item) => <option value={item.id} key={item.id}>{localized(item.title, locale)}</option>)}
      </select>
    </label>}
    {author && <details className="panel"><summary>{t('addCourse')}</summary><div className="pt-4"><CourseForm roles={roles} onSaved={(item) => setId(item.id)} /></div></details>}
    {course && <><section className="panel stack"><h2>{author ? t('editCourse') : localized(course.title, locale)}</h2>
      <CourseForm key={id} course={course} roles={roles} /></section><CourseStructure key={id} course={course} author={author} /></>}
  </div>;
}
