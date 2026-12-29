'use client';

import { useTranslations } from 'next-intl';
import type { Concept } from '@/features/admin/content';
import { field, list } from './fields';

export const kinds = ['word', 'phrase', 'sentence'] as const;

export function ConceptFields({ concept }: { concept?: Concept }) {
  const t = useTranslations('admin');
  return <>
    {!concept && <>
      <label className="field"><span>{t('kind')}</span><select className="control" name="kind">{kinds.map((kind) => <option key={kind} value={kind}>{t(kind)}</option>)}</select></label>
      <label className="field"><span>{t('externalId')}</span><input className="control" name="external_id" maxLength={120} /></label>
    </>}
    <label className="field"><span>{t('level')}</span><input className="control" type="number" name="level" required min={1} max={10} defaultValue={concept?.level ?? 1} /></label>
    <label className="field"><span>{t('partOfSpeech')}</span><input className="control" name="pos" maxLength={40} defaultValue={concept?.pos ?? ''} /></label>
    <label className="field"><span>{t('gloss')}</span><input className="control" name="gloss" maxLength={300} defaultValue={concept?.gloss_en ?? ''} /></label>
    <label className="field"><span>{t('tags')}</span><textarea className="control" name="tags" rows={2} defaultValue={concept?.tags.join('\n')} /></label>
    <label className="field"><span>{t('linkedConcepts')}</span><textarea className="control" name="links" rows={2} defaultValue={concept?.linked_concept_ids.join('\n')} /></label>
    <label className="field"><span>{t('imageKey')}</span><input className="control" name="image" maxLength={300} defaultValue={concept?.image_key ?? ''} /></label>
  </>;
}

export function conceptFields(data: FormData) {
  return {
    level: Number(field(data, 'level')),
    pos: field(data, 'pos') || undefined,
    gloss_en: field(data, 'gloss') || undefined,
    tags: list(data, 'tags'),
    linked_concept_ids: list(data, 'links'),
  };
}
