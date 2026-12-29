'use client';

import { useTranslations } from 'next-intl';
import type { FormEvent } from 'react';
import { cms, useCmsSave, type Expression, type ExpressionInput } from '@/features/admin/content';
import { Button } from '@/components/ui/button';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import { LoadError } from '@/components/status';
import { field, lang, LanguageSelect, list } from './fields';

const registers = ['neutral', 'formal', 'informal', 'regional'] as const;

export function ExpressionForm({ conceptId, expression, editable }: {
  conceptId: string;
  expression?: Expression;
  editable: boolean;
}) {
  const t = useTranslations('admin');
  const common = useTranslations('common');
  const save = useCmsSave(async (body: ExpressionInput) => expression
    ? cms.updateExpression({ id: expression.id, body })
    : cms.createExpression({ conceptId, body }));
  const remove = useCmsSave(cms.deleteExpression);
  const audio = useCmsSave(cms.attachAudio);
  const {
    open: confirmDelete,
    setOpen: setConfirmDelete,
    close: closeDelete,
    triggerRef: deleteTrigger,
    cancelRef: cancelDelete,
  } = useConfirmDialog();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editable) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const register = registers.find((item) => field(data, 'register') === item) ?? 'neutral';
    save.mutate({
      lang: lang(data, 'lang'),
      text: field(data, 'text'),
      is_primary: data.has('primary'),
      accepted_variants: list(data, 'variants'),
      tokens: list(data, 'tokens'),
      register,
      notes: field(data, 'notes') || undefined,
    }, { onSuccess: () => { if (!expression) form.reset(); } });
  }

  return <div className="panel stack">
    {expression && <h3 lang={expression.lang}>{expression.text}</h3>}
    <form className="stack" onSubmit={submit} aria-label={expression ? t(editable ? 'editExpression' : 'expressionText') : t('addExpression')}>
      <fieldset className="stack" disabled={!editable}>
        <LanguageSelect value={expression?.lang} />
        <label className="field"><span>{t('expressionText')}</span><input className="control" name="text" defaultValue={expression?.text} required maxLength={500} /></label>
        <label className="line"><input type="checkbox" name="primary" defaultChecked={expression?.is_primary ?? false} />{t('primary')}</label>
        <label className="field"><span>{t('variants')}</span><textarea className="control" name="variants" rows={2} defaultValue={expression?.accepted_variants.join('\n')} /></label>
        <label className="field"><span>{t('tokens')}</span><textarea className="control" name="tokens" rows={2} defaultValue={expression?.tokens?.join('\n')} /></label>
        <label className="field"><span>{t('register')}</span><select className="control" name="register" defaultValue={expression?.register ?? 'neutral'}>
          {registers.map((item) => <option key={item} value={item}>{t(item)}</option>)}
        </select></label>
        <label className="field"><span>{t('notes')}</span><textarea className="control" name="notes" defaultValue={expression?.notes ?? ''} /></label>
      </fieldset>
      {save.isError && <LoadError />}{save.isSuccess && <p role="status">{t('saved')}</p>}
      {editable && <div><Button type="submit" disabled={save.isPending}>{expression ? common('save') : t('addExpression')}</Button></div>}
    </form>
    {expression && <>
      {expression.audio.length > 0 && <ul className="divide">{expression.audio.map((clip) => <li key={clip.id} className="between">
        <span className="chip">{t(clip.status)}</span>{clip.url && <audio controls preload="none" src={clip.url} aria-label={t('audio')} />}
      </li>)}</ul>}
      {editable && <><details><summary>{t('attachAudio')}</summary><form className="stack pt-3" onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        const file = data.get('audio');
        if (file instanceof File && file.size > 0) audio.mutate({ id: expression.id, file, speaker: field(data, 'speaker') || undefined }, { onSuccess: () => form.reset() });
      }}>
        <label className="field"><span>{t('audio')}</span><input className="control" name="audio" type="file" accept="audio/*" required /></label>
        <label className="field"><span>{t('speaker')}</span><input className="control" name="speaker" maxLength={80} /></label>
        {audio.isError && <LoadError />}{audio.isSuccess && <p role="status">{t('saved')}</p>}
        <div><Button type="submit" disabled={audio.isPending}>{t('attachAudio')}</Button></div>
      </form></details>
      <div>{confirmDelete ? <div className="stack" role="alertdialog" aria-labelledby={`delete-expression-${expression.id}`}>
        <p id={`delete-expression-${expression.id}`} className="small muted">{t('deleteExpression')}</p>
        <div className="line">
          <Button ref={cancelDelete} type="button" variant="secondary" onClick={closeDelete}>{common('back')}</Button>
          <Button type="button" variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(expression.id)}>{t('confirmDelete')}</Button>
        </div>
      </div> : <Button ref={deleteTrigger} type="button" variant="danger" onClick={() => setConfirmDelete(true)}>{t('deleteExpression')}</Button>}</div>
      {remove.isError && <LoadError />}</>}
    </>}
  </div>;
}
