'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { User } from '@/features/auth/hooks';
import { useAdminAudio, useCmsSave, cms } from '@/features/admin/content';
import { useDecideContribution, useReviewQueue, useSetRoles, useUsers, type Role } from '@/features/admin/moderation';
import type { Contribution } from '@/features/contribute/hooks';
import { Submission } from '@/components/contribute/submission';
import { LoadError, Loading } from '@/components/status';
import { Button } from '@/components/ui/button';
import { field } from './fields';

const roles = ['learner', 'native_speaker', 'reviewer', 'admin'] as const satisfies readonly Role[];

function RoleForm({ user }: { user: User }) {
  const t = useTranslations('admin');
  const save = useSetRoles();
  return <form className="stack" onSubmit={(event) => {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    save.mutate({ id: user.id, roles: roles.filter((role) => data.has(role)) });
  }}>
    <h2 className="text-lg">{user.display_name}</h2><p className="muted small">{user.email}</p>
    <fieldset><legend className="small muted">{t('role')}</legend>
      <div className="line">{roles.map((role) => <label className="line" key={role}><input type="checkbox" name={role} defaultChecked={user.roles.includes(role)} />{t(role)}</label>)}</div>
    </fieldset>
    {save.isError && <LoadError />}{save.isSuccess && <p role="status">{t('saved')}</p>}
    <div><Button type="submit" variant="secondary" disabled={save.isPending}>{t('saveRoles')}</Button></div>
  </form>;
}

export function UsersPage() {
  const t = useTranslations('admin'); const common = useTranslations('common');
  const [query, setQuery] = useState(''); const [cursor, setCursor] = useState<string>();
  const users = useUsers(query, cursor);
  return <div className="stack-large"><h1>{t('users')}</h1>
    <form className="panel line line-end" onSubmit={(event) => { event.preventDefault(); setCursor(undefined); setQuery(field(new FormData(event.currentTarget), 'query')); }}>
      <label className="field grow"><span>{t('search')}</span><input type="search" className="control" name="query" maxLength={100} /></label>
      <Button type="submit">{t('search')}</Button>
    </form>
    {users.isError ? <LoadError retry={() => void users.refetch()} /> : !users.data ? <Loading /> : users.data.items.length
      ? <ul className="panel divide">{users.data.items.map((user) => <li key={user.id}><RoleForm user={user} /></li>)}</ul>
      : <p className="panel muted">{common('empty')}</p>}
    {users.data?.next_cursor && <div><Button variant="secondary" onClick={() => setCursor(users.data?.next_cursor ?? undefined)}>{t('next')}</Button></div>}
  </div>;
}

function ReviewSubmission({ item }: { item: Contribution }) {
  const t = useTranslations('admin'); const save = useDecideContribution();
  return <form className="stack" onSubmit={(event) => {
    event.preventDefault();
    const submitter = typeof SubmitEvent !== 'undefined' && event.nativeEvent instanceof SubmitEvent
      ? event.nativeEvent.submitter
      : undefined;
    const data = new FormData(event.currentTarget, submitter);
    save.mutate({ id: item.id, decision: field(data, 'decision') === 'reject' ? 'reject' : 'accept',
      corrected: field(data, 'corrected') || undefined, note: field(data, 'note') || undefined });
  }}><Submission item={item} />
    {item.type === 'translate' && <label className="field"><span>{t('correctedText')}</span><textarea className="control" rows={2} name="corrected" maxLength={500} /></label>}
    <label className="field"><span>{t('notes')}</span><input className="control" name="note" maxLength={500} /></label>
    <div className="line"><Button name="decision" value="accept" type="submit" disabled={save.isPending}>{t('approve')}</Button>
      <Button name="decision" value="reject" type="submit" variant="secondary" disabled={save.isPending}>{t('reject')}</Button></div>
    {save.isError && <LoadError />}
  </form>;
}

export function ReviewAdminPage() {
  const t = useTranslations('admin'); const common = useTranslations('common');
  const [audioCursor, setAudioCursor] = useState<string>(); const [reviewCursor, setReviewCursor] = useState<string>();
  const audio = useAdminAudio(audioCursor); const queue = useReviewQueue(reviewCursor);
  const reviewAudio = useCmsSave(cms.reviewAudio);
  return <div className="stack-large"><h1>{t('review')}</h1>
    <section className="panel stack"><h2>{t('audio')}</h2>
      {audio.isError ? <LoadError retry={() => void audio.refetch()} /> : !audio.data ? <Loading /> : audio.data.items.length
        ? <ul className="divide">{audio.data.items.map((item) => <li key={item.id} className="stack">
          <p>{item.speaker_label || item.expression_id}</p>{item.url && <audio controls preload="none" src={item.url} aria-label={t('audio')} />}
          <div className="line"><Button disabled={reviewAudio.isPending} onClick={() => reviewAudio.mutate({ id: item.id, status: 'approved' })}>{t('approve')}</Button>
            <Button variant="secondary" disabled={reviewAudio.isPending} onClick={() => reviewAudio.mutate({ id: item.id, status: 'rejected' })}>{t('reject')}</Button></div>
        </li>)}</ul> : <p className="muted">{common('empty')}</p>}
      {reviewAudio.isError && <LoadError />}
      {audio.data?.next_cursor && <div><Button variant="secondary" onClick={() => setAudioCursor(audio.data?.next_cursor ?? undefined)}>{t('next')}</Button></div>}
    </section>
    <section className="panel stack"><h2>{common('contribute')}</h2>
      {queue.isError ? <LoadError retry={() => void queue.refetch()} /> : !queue.data ? <Loading /> : queue.data.items.length
        ? <ul className="divide">{queue.data.items.map((item) => <li key={item.id}><ReviewSubmission item={item} /></li>)}</ul>
        : <p className="muted">{common('empty')}</p>}
      {queue.data?.next_cursor && <div><Button variant="secondary" onClick={() => setReviewCursor(queue.data?.next_cursor ?? undefined)}>{t('next')}</Button></div>}
    </section>
  </div>;
}
