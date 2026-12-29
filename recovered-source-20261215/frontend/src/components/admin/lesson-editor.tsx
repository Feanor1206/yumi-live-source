'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { problemCode, problemIssues } from '@/features/errors';
import { cms, useAdminLesson, useCmsSave, useSaveLessonItems, type LessonItem } from '@/features/admin/content';
import { canAuthorContent } from '@/features/admin/workflow';
import { useCurrentUser } from '@/features/auth/hooks';
import { localized } from '@/features/learn/hooks';
import { Button } from '@/components/ui/button';
import { LoadError, Loading } from '@/components/status';
import { field, LocalizedFields, localText } from './fields';
import { LessonItems } from './lesson-items';

export function LessonEditor({ id }: { id: string }) {
  const locale = useLocale();
  const t = useTranslations('admin');
  const common = useTranslations('common');
  const loaded = useAdminLesson(id);
  const roles = useCurrentUser().data?.roles ?? [];
  const author = canAuthorContent(roles);
  const reviewer = roles.includes('admin') || roles.includes('reviewer');
  const update = useCmsSave(cms.updateLesson);
  const publish = useCmsSave(cms.publish);
  const saveItems = useSaveLessonItems();
  const [editedItems, setEditedItems] = useState<LessonItem[] | null>(null);
  if (loaded.isError) return <LoadError retry={() => void loaded.refetch()} />;
  if (!loaded.data) return <Loading />;
  const lesson = loaded.data;
  const draftLesson = lesson.status === 'draft' && !publish.isSuccess;
  const canEditItems = author && draftLesson;
  const itemUpdatePending = saveItems.isPending || publish.isPending;
  const draft = canEditItems ? editedItems : null;
  const errors = problemCode(publish.error) === 'LESSON_NOT_PUBLISHABLE' ? problemIssues(publish.error) : undefined;

  return <section className="panel stack-large"><div className="between"><h2>{localized(lesson.title, locale)}</h2><span className="chip">{t(lesson.status)}</span></div>
    {author && lesson.status !== 'archived' && <form className="stack" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      update.mutate({ id, body: { title: localText(data, 'title'), position: Number(field(data, 'position')), tip_markdown: localText(data, 'tip') } });
    }}>
      <label className="field"><span>{t('position')}</span><input className="control" type="number" name="position" min={1} defaultValue={lesson.position} required /></label>
      <LocalizedFields name="title" label={t('name')} value={lesson.title} />
      <LocalizedFields name="tip" label={t('tip')} value={lesson.tip_markdown} large />
      {update.isError && <LoadError />}{update.isSuccess && <p role="status">{t('saved')}</p>}
      <div><Button type="submit" disabled={update.isPending}>{common('save')}</Button></div>
    </form>}
    <section className="stack" aria-label={t('lessonItems')}>
      <h3>{t('lessonItems')}</h3>
      <LessonItems items={draft ?? lesson.items} pending={itemUpdatePending} onEdit={canEditItems ? (items) => {
        saveItems.reset();
        setEditedItems(items);
      } : undefined} />
      {canEditItems ? <>
        {saveItems.isError && <LoadError />}{saveItems.isSuccess && <p role="status">{t('saved')}</p>}
        {draft && <p className="small muted">{t('saveItemsBeforePublish')}</p>}
        <div><Button disabled={!draft || itemUpdatePending} onClick={() => {
          if (!draft) return;
          saveItems.mutate({ id, items: draft.map((item, index) => ({ ...item, position: index + 1 })) }, {
            onSuccess: () => setEditedItems(null),
          });
        }}>{common('save')}</Button></div>
      </> : !draftLesson && <p className="small muted">{t('draftItemsOnly')}</p>}
    </section>
    {reviewer && lesson.status !== 'archived' && <div className="stack"><div><Button type="button" variant="secondary" disabled={itemUpdatePending || !!draft} onClick={() => publish.mutate(id)}>{t('publish')}</Button></div>
      {errors?.length ? <ul role="alert" className="alert divide">{errors.map((issue, index) => <li key={index}>{issue.field ? `${issue.field} · ` : ''}{issue.message}</li>)}</ul>
        : publish.isError ? <LoadError /> : null}
      {publish.isSuccess && <p role="status">{t('published')}</p>}
    </div>}
  </section>;
}
