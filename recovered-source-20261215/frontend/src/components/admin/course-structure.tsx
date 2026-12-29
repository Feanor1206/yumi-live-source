'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { cms, useCmsSave, usePublishedPath, type Course } from '@/features/admin/content';
import { localized } from '@/features/learn/hooks';
import { Button } from '@/components/ui/button';
import { LoadError, Loading } from '@/components/status';
import { field, LocalizedFields, localText } from './fields';
import { LessonEditor } from './lesson-editor';

export function CourseStructure({ course, author }: { course: Course; author: boolean }) {
  const t = useTranslations('admin');
  const locale = useLocale();
  const path = usePublishedPath(course.id);
  const addUnit = useCmsSave(cms.createUnit);
  const saveUnit = useCmsSave(cms.updateUnit);
  const addLesson = useCmsSave(cms.createLesson);
  const [unit, setUnit] = useState('');
  const [lesson, setLesson] = useState('');
  const selected = path.data?.units.find(({ id }) => id === unit);

  return <div className="stack-large">
    <section className="panel stack"><h2>{t('unitsAndLessons')}</h2>
      {path.isError ? <LoadError retry={() => void path.refetch()} /> : path.isPending ? <Loading />
        : (path.data?.units ?? []).map((entry) => <div key={entry.id} className="stack"><div className="between">
          <h3>{localized(entry.title, locale)}</h3>{author && <Button type="button" variant="secondary" onClick={() => setUnit(entry.id)}>{t('select')}</Button>}
        </div><ul className="divide">{entry.lessons.map((item) => <li key={item.id}><button className="text-link action-link" type="button" onClick={() => setLesson(item.id)}>{localized(item.title, locale)}</button></li>)}</ul></div>)}
      <p className="small muted">{t('openDraft')}</p>
      <form className="line line-end" onSubmit={(event) => { event.preventDefault(); setLesson(field(new FormData(event.currentTarget), 'lesson')); }}>
        <label className="field grow"><span>{t('lessonId')}</span><input className="control" name="lesson" required pattern="[a-fA-F0-9\-]{36}" /></label>
        <Button type="submit" variant="secondary">{t('open')}</Button>
      </form>
    </section>
    {author && <><details className="panel"><summary>{t('addUnit')}</summary><form className="stack pt-4" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      addUnit.mutate({ courseId: course.id, body: { position: Number(field(data, 'position')), title: localText(data, 'title'), description: localText(data, 'description') } }, { onSuccess: ({ id }) => setUnit(id) });
    }}>
      <label className="field"><span>{t('position')}</span><input className="control" type="number" name="position" min={1} required /></label>
      <LocalizedFields name="title" label={t('name')} /><LocalizedFields name="description" label={t('description')} large />
      {addUnit.isError && <LoadError />}<div><Button type="submit" disabled={addUnit.isPending}>{t('addUnit')}</Button></div>
    </form></details>
    <section className="panel stack"><h2>{t('editUnit')}</h2>
      <label className="field"><span>{t('unitId')}</span><input className="control" value={unit} onChange={(event) => setUnit(event.currentTarget.value.trim())} /></label>
      <form key={unit} className="stack" onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        saveUnit.mutate({ id: unit, body: { title: localText(data, 'title'), position: Number(field(data, 'position')), description: localText(data, 'description') } });
      }}>
        <label className="field"><span>{t('position')}</span><input className="control" type="number" name="position" min={1} required defaultValue={selected?.position} /></label>
        <LocalizedFields name="title" label={t('name')} value={selected?.title} /><LocalizedFields name="description" label={t('description')} large value={selected?.description} />
        {saveUnit.isError && <LoadError />}{saveUnit.isSuccess && <p role="status">{t('saved')}</p>}
        <div><Button type="submit" disabled={!unit || saveUnit.isPending}>{t('editUnit')}</Button></div>
      </form>
      <details><summary>{t('addLesson')}</summary><form className="stack pt-4" onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        addLesson.mutate({ unitId: unit, body: { position: Number(field(data, 'position')), title: localText(data, 'title'), tip_markdown: localText(data, 'tip') } }, { onSuccess: ({ id }) => setLesson(id) });
      }}>
        <label className="field"><span>{t('position')}</span><input className="control" type="number" name="position" min={1} required /></label>
        <LocalizedFields name="title" label={t('name')} /><LocalizedFields name="tip" label={t('tip')} large />
        {addLesson.isError && <LoadError />}<div><Button type="submit" disabled={!unit || addLesson.isPending}>{t('addLesson')}</Button></div>
      </form></details>
    </section></>}
    {lesson && <LessonEditor key={lesson} id={lesson} />}
  </div>;
}
