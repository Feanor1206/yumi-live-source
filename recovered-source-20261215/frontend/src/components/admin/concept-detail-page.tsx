'use client';

import { useTranslations } from 'next-intl';
import { cms, useAdminConcept, useCmsSave } from '@/features/admin/content';
import { canAuthorContent, publicationStatuses } from '@/features/admin/workflow';
import { useCurrentUser } from '@/features/auth/hooks';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { LoadError, Loading } from '@/components/status';
import { ConceptFields, conceptFields } from './concept-fields';
import { ExpressionForm } from './expression-form';
import { field, StatusSelect } from './fields';

export function ConceptPage({ id }: { id: string }) {
  const t = useTranslations('admin');
  const common = useTranslations('common');
  const record = useAdminConcept(id);
  const save = useCmsSave(cms.updateConcept);
  const roles = useCurrentUser().data?.roles ?? [];
  const author = canAuthorContent(roles);
  if (record.isError) return <LoadError retry={() => void record.refetch()} />;
  if (!record.data) return <Loading />;
  const concept = record.data;
  const choices = publicationStatuses(concept.status, roles);
  const canChangeStatus = choices.length > 1;
  const editable = author && concept.status !== 'archived';

  return <div className="stack-large">
    <Link className="text-link action-link" href="/admin/content">{t('vocabulary')}</Link>
    <h1>{concept.expressions.find(({ is_primary }) => is_primary)?.text || concept.external_id || t('editConcept')}</h1>
    <details className="panel"><summary>{t('editConcept')}</summary><form className="stack pt-4" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const status = choices.find((choice) => choice === field(data, 'status'));
      if (!author) {
        if (status && status !== concept.status) save.mutate({ id, body: { status } });
        return;
      }
      save.mutate({
        id,
        body: {
          ...conceptFields(data),
          status,
          image_key: field(data, 'image') || null,
        },
      });
    }}>
      {canChangeStatus ? <StatusSelect key={concept.status} value={concept.status} choices={choices} />
        : <div><span className="chip">{t(concept.status)}</span></div>}
      <fieldset className="stack" disabled={!author}><ConceptFields concept={concept} /></fieldset>
      {save.isError && <LoadError />}{save.isSuccess && <p role="status">{t('saved')}</p>}
      {(author || canChangeStatus) && <div><Button type="submit" disabled={save.isPending}>{common('save')}</Button></div>}
    </form></details>
    <section className="stack"><h2>{t('expressions')}</h2>
      {concept.expressions.map((expression) => <ExpressionForm key={expression.id} expression={expression} conceptId={id} editable={editable} />)}
      {editable && <><h3>{t('addExpression')}</h3><ExpressionForm conceptId={id} editable /></>}
    </section>
  </div>;
}
