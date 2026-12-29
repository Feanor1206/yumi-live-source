'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { problemIssues } from '@/features/errors';
import { localized } from '@/features/learn/hooks';
import { cms, useAdminCourses, useCmsSave, type ImportDocument } from '@/features/admin/content';
import { Button } from '@/components/ui/button';
import { LoadError } from '@/components/status';
import { field, isRecord } from './fields';

function isImportDocument(value: unknown): value is ImportDocument {
  if (!isRecord(value)) return false;
  if (value.format_version !== 1 || !Array.isArray(value.concepts)) return false;
  if (!value.concepts.every((concept) => isRecord(concept))) return false;
  if (value.courses !== undefined && !Array.isArray(value.courses)) return false;
  if (value.orthography_variants !== undefined && !Array.isArray(value.orthography_variants)) return false;
  return true;
}

function downloadJson(data: unknown, name: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export function ImportPage() {
  const t = useTranslations('admin');
  const locale = useLocale();
  const [source, setSource] = useState('');
  const [validated, setValidated] = useState<string>();
  const [invalid, setInvalid] = useState(false);
  const importer = useCmsSave(cms.import);
  const courses = useAdminCourses();
  const exporter = useCmsSave(cms.export);

  function edit(value: string) {
    setSource(value);
    setValidated(undefined);
    setInvalid(false);
    importer.reset();
  }

  function run(dryRun: boolean) {
    if (!dryRun && source !== validated) return;
    let body: ImportDocument;
    try {
      const parsed: unknown = JSON.parse(source);
      if (!isImportDocument(parsed)) throw new Error('Invalid import document');
      body = parsed;
    } catch {
      setInvalid(true);
      return;
    }
    importer.mutate({ body, dryRun }, { onSuccess: (report) => {
      setValidated(dryRun && !report.errors.length ? source : undefined);
    }, onError: () => setValidated(undefined) });
  }

  const issues = problemIssues(importer.error);
  const report = importer.data;

  return <div className="stack-large"><h1>{t('importTitle')}</h1>
    <form className="panel stack" onSubmit={(event) => { event.preventDefault(); run(true); }}>
      <label className="field"><span>{t('jsonFile')}</span><input className="control" type="file" accept=".json,application/json"
        disabled={importer.isPending} onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) void file.text().then(edit).catch(() => setInvalid(true));
        }} /></label>
      <label className="field"><span>JSON</span><textarea className="control font-mono" rows={12} value={source} required
        disabled={importer.isPending} onChange={(event) => edit(event.currentTarget.value)} /></label>
      {invalid && <p className="alert" role="alert">{t('invalidJson')}</p>}
      {issues?.length ? <ul className="alert divide" role="alert">{issues.map((issue, index) => <li key={index}>{issue.path ?? issue.field}{' '}{issue.message}</li>)}</ul>
        : importer.isError ? <LoadError /> : null}
      <div className="line"><Button type="submit" variant="secondary" disabled={importer.isPending}>{t('dryRun')}</Button>
        {validated === source && <Button type="button" disabled={importer.isPending} onClick={() => run(false)}>{t('confirmImport')}</Button>}</div>
      {report && <div className="stack" role="status">
        <p>{t(report.dry_run ? 'dryRunResult' : 'imported')}</p>
        <dl className="score-grid">{(['created', 'updated', 'unchanged'] as const).map((key) => <div key={key}>
          <dt>{t(key)}</dt><dd><strong className="mono-value">{Object.values(report[key]).reduce((sum, count) => sum + count, 0)}</strong></dd>
        </div>)}</dl>
        {report.errors.length > 0 && <ul className="alert divide">{report.errors.map(({ path, message }, index) => <li key={index}>{path}{' '}{message}</li>)}</ul>}
      </div>}
    </form>
    <form className="panel stack" onSubmit={(event) => {
      event.preventDefault();
      const id = field(new FormData(event.currentTarget), 'course');
      if (id) exporter.mutate(id, { onSuccess: (value) => downloadJson(value, 'bislama-course.json') });
    }}><h2>{t('exportCourse')}</h2>
      <label className="field"><span>{t('courses')}</span><select className="control" name="course" required>
        <option value="">{t('select')}</option>{courses.data?.map((course) => <option key={course.id} value={course.id}>{localized(course.title, locale)}</option>)}
      </select></label>
      {(exporter.isError || courses.isError) && <LoadError />}
      <div><Button type="submit" variant="secondary" disabled={exporter.isPending}>{t('exportCourse')}</Button></div>
    </form>
  </div>;
}
