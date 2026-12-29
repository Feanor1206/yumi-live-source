'use client';

import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { useCreateExport, useExport, usePromptImport } from '@/features/admin/moderation';
import { Button } from '@/components/ui/button';
import { LoadError } from '@/components/status';
import { field, isRecord } from './fields';

type PromptImportBody = Parameters<ReturnType<typeof usePromptImport>['mutate']>[0];
type PromptEntry = PromptImportBody['prompts'][number];

function parsePromptEntry(value: unknown): PromptEntry | null {
  if (!isRecord(value)) return null;
  if (typeof value.text !== 'string' || !value.text.trim()) return null;
  if (value.lang !== 'bi' && value.lang !== 'vi') return null;
  if (value.domain !== undefined && typeof value.domain !== 'string') return null;
  if (value.source_ref !== undefined && typeof value.source_ref !== 'string') return null;
  if (value.expression_id !== undefined && typeof value.expression_id !== 'string') return null;
  return {
    text: value.text,
    lang: value.lang,
    ...(value.domain !== undefined ? { domain: value.domain } : {}),
    ...(value.source_ref !== undefined ? { source_ref: value.source_ref } : {}),
    ...(value.expression_id !== undefined ? { expression_id: value.expression_id } : {}),
  };
}

function parsePromptImport(value: unknown): PromptImportBody | null {
  if (!isRecord(value) || !Array.isArray(value.prompts)) return null;
  const prompts: PromptEntry[] = [];
  for (const item of value.prompts) {
    const entry = parsePromptEntry(item);
    if (!entry) return null;
    prompts.push(entry);
  }
  return { prompts };
}

export function DatasetPage() {
  const t = useTranslations('admin');
  const errors = useTranslations('errors');
  const createExport = useCreateExport();
  const job = useExport(createExport.data?.id);
  const imports = usePromptImport();
  const [invalid, setInvalid] = useState(false);
  const [invalidSince, setInvalidSince] = useState(false);

  function importPrompts(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const raw = field(new FormData(event.currentTarget), 'prompts');
    try {
      const parsed: unknown = JSON.parse(raw);
      const body = parsePromptImport(parsed);
      if (!body) throw new Error('Expected prompts');
      setInvalid(false);
      imports.mutate(body);
    } catch {
      setInvalid(true);
    }
  }

  function startExport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const since = field(data, 'since');
    let sinceIso: string | undefined;
    if (since) {
      const parsed = Date.parse(since);
      if (!Number.isFinite(parsed)) {
        setInvalidSince(true);
        return;
      }
      sinceIso = new Date(parsed).toISOString();
    }
    setInvalidSince(false);
    createExport.mutate({ since: sinceIso, include_audio: data.has('audio') });
  }

  return <div className="stack-large"><h1>{t('dataset')}</h1>
    <form className="panel stack" onSubmit={importPrompts}>
      <h2>{t('promptImport')}</h2><label className="field"><span>JSON</span><textarea className="control font-mono" rows={9} name="prompts" required /></label>
      {invalid && <p role="alert" className="alert">{t('invalidJson')}</p>}{imports.isError && <LoadError />}
      {imports.isSuccess && <p role="status">{t('imported')}</p>}
      <div><Button type="submit" disabled={imports.isPending}>{t('promptImport')}</Button></div>
    </form>
    <form className="panel stack" onSubmit={startExport}>
      <h2>{t('datasetExport')}</h2>
      <label className="field"><span>{t('since')}</span>
        <input className="control" type="datetime-local" name="since" aria-invalid={invalidSince || undefined}
          onChange={() => { if (invalidSince) setInvalidSince(false); }} />
      </label>
      {invalidSince && <p role="alert" className="alert">{errors('VALIDATION_FAILED')}</p>}
      <label className="line"><input type="checkbox" name="audio" defaultChecked />{t('includeAudio')}</label>
      {(job.isError || createExport.isError) && <LoadError />}
      {job.data && <div className="line" role="status"><span>{t(job.data.status)}</span>
        {job.data.download_url && <a className="text-link action-link" href={job.data.download_url}>{t('download')}</a>}
      </div>}
      <div><Button type="submit" disabled={createExport.isPending}>{t('datasetExport')}</Button></div>
    </form>
  </div>;
}
