'use client';

import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { cms, useCmsSave, useOrthography } from '@/features/admin/content';
import { Button } from '@/components/ui/button';
import { LoadError, Loading } from '@/components/status';
import { field } from './fields';

export function OrthographyPage() {
  const t = useTranslations('admin');
  const common = useTranslations('common');
  const variants = useOrthography();
  const save = useCmsSave(cms.replaceOrthography);
  const [invalid, setInvalid] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const lines = field(new FormData(event.currentTarget), 'entries').split(/\r?\n/).filter(Boolean);
    const entries = lines.map((line) => line.split('\t').map((part) => part.trim()));
    if (entries.some((entry) => entry.length !== 2 || entry.some((part) => !part))) { setInvalid(true); return; }
    setInvalid(false);
    save.mutate(entries.map(([variant, canonical]) => ({ lang: 'bi', variant, canonical })));
  }

  return <div className="stack-large"><h1>{t('orthography')}</h1>
    {variants.isError ? <LoadError retry={() => void variants.refetch()} /> : !variants.data ? <Loading /> : <form className="panel stack" onSubmit={submit}>
      <p className="muted small">{t('orthographyHelp')}</p>
      <label className="field"><span>{t('orthography')}</span><textarea className="control font-mono" rows={12} name="entries"
        defaultValue={variants.data.map(({ variant, canonical }) => `${variant}\t${canonical}`).join('\n')} /></label>
      {invalid && <p className="alert" role="alert">{t('orthographyInvalid')}</p>}
      {save.isError && <LoadError />}{save.isSuccess && <p role="status">{t('saved')}</p>}
      <div><Button type="submit" disabled={save.isPending}>{common('save')}</Button></div>
    </form>}
  </div>;
}
