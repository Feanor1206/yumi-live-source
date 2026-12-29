'use client';

import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { cms, useAdminConcepts, useCmsSave, type VocabularyQuery } from '@/features/admin/content';
import { canAuthorContent } from '@/features/admin/workflow';
import { useCurrentUser } from '@/features/auth/hooks';
import { Link, useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { LoadError, Loading } from '@/components/status';
import { ConceptFields, conceptFields, kinds } from './concept-fields';
import { field, LanguageSelect, statuses, StatusSelect } from './fields';

export function ConceptsPage() {
  const t = useTranslations('admin');
  const common = useTranslations('common');
  const [filter, setFilter] = useState<VocabularyQuery>({ limit: 30 });
  const concepts = useAdminConcepts(filter);
  const create = useCmsSave(cms.createConcept);
  const router = useRouter();
  const author = canAuthorContent(useCurrentUser().data?.roles ?? []);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setFilter({
      limit: 30,
      q: field(data, 'q') || undefined,
      kind: kinds.find((kind) => field(data, 'kind') === kind),
      status: statuses.find((status) => field(data, 'status') === status),
      missing_lang: (['bi', 'vi'] as const).find((value) => field(data, 'missing_lang') === value),
    });
  }

  function createConcept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const kind = kinds.find((value) => field(data, 'kind') === value);
    if (!kind) return;
    create.mutate(
      { kind, ...conceptFields(data), external_id: field(data, 'external_id') || undefined, image_key: field(data, 'image') || undefined },
      { onSuccess: (concept) => router.push(`/admin/content/${concept.id}`) },
    );
  }

  return <div className="stack-large"><h1>{t('vocabulary')}</h1>
    <form className="panel stack" onSubmit={search}>
      <label className="field"><span>{t('search')}</span><input className="control" type="search" name="q" maxLength={100} /></label>
      <div className="course-options"><StatusSelect all /><label className="field"><span>{t('kind')}</span><select className="control" name="kind">
        <option value="">{t('all')}</option>{kinds.map((kind) => <option key={kind} value={kind}>{t(kind)}</option>)}</select></label>
        <LanguageSelect name="missing_lang" label={t('missingLanguage')} all /></div>
      <div><Button type="submit">{t('search')}</Button></div>
    </form>
    {concepts.isError ? <LoadError retry={() => void concepts.refetch()} /> : !concepts.data ? <Loading /> : <section className="panel stack">
      {concepts.data.items.length ? <ul className="divide">{concepts.data.items.map((concept) => {
        const primary = concept.expressions.find(({ is_primary }) => is_primary);
        const secondary = concept.expressions.find((entry) => entry.is_primary && entry.id !== primary?.id)
          ?? concept.expressions.find((entry) => entry.id !== primary?.id);
        return <li className="between admin-concept-row" key={concept.id}>
          <div className="admin-concept-main">
            <Link className="text-link action-link admin-concept-link" lang={primary?.lang} href={`/admin/content/${concept.id}`}>
              {primary?.text || concept.external_id || concept.id}
            </Link>
            {secondary?.text ? <span className="muted small" lang={secondary.lang}>{secondary.text}</span>
              : concept.gloss_en ? <span className="muted small" lang="en">{concept.gloss_en}</span> : null}
          </div>
          <div className="line admin-concept-meta">
            <span className="small muted">{t(concept.kind)}</span>
            <span className="chip">{t(concept.status)}</span>
          </div>
        </li>;
      })}</ul> : <p className="muted">{common('empty')}</p>}
      {concepts.data.next_cursor && <div><Button type="button" variant="secondary" onClick={() => setFilter({ ...filter, cursor: concepts.data?.next_cursor ?? undefined })}>{t('next')}</Button></div>}
    </section>}
    {author && <details className="panel"><summary>{t('addConcept')}</summary><form className="stack pt-4" onSubmit={createConcept}>
      <ConceptFields />{create.isError && <LoadError />}<div><Button type="submit" disabled={create.isPending}>{t('addConcept')}</Button></div>
    </form></details>}
  </div>;
}
