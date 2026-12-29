'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { problemStatus } from '@/features/errors';
import {
  useConsent, useContributionVote, useSubmitContribution, useTask,
  type TaskKind, type TaskLanguage,
} from '@/features/contribute/hooks';
import { Link } from '@/i18n/navigation';
import { LoadError, Loading } from '@/components/status';
import { RecordingControl } from '@/components/recording-control';
import { Button } from '@/components/ui/button';
import { YumiArtHeader, YumiProp } from '@/components/yumi/art';
import { Submission } from './submission';

type Task = NonNullable<ReturnType<typeof useTask>['data']>;

function TaskForm({ task, next, autoFocus }: { task: Task; next: () => void; autoFocus?: boolean }) {
  const t = useTranslations('contribution');
  const common = useTranslations('common');
  const submit = useSubmitContribution();
  const vote = useContributionVote();
  const panelRef = useRef<HTMLDivElement>(null);
  const [audio, setAudio] = useState<string | null>(null);
  const [text, setText] = useState('');
  const done = submit.isSuccess || vote.isSuccess;
  const locked = submit.isPending || vote.isPending || done;
  const prompt = task.prompt;
  const contribution = task.type === 'validate' ? task.contribution : undefined;
  const submissionUnavailable = task.type === 'record' && problemStatus(submit.error) === 503;

  useEffect(() => {
    if (autoFocus) panelRef.current?.focus();
  }, [autoFocus]);

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!prompt || locked) return;
    if (task.type === 'translate' && text.trim() && task.target_lang) {
      submit.mutate({ type: 'translate', prompt_id: prompt.prompt_id, lang: task.target_lang, text: text.trim() });
    } else if (task.type === 'record' && audio) {
      submit.mutate({ type: 'record', prompt_id: prompt.prompt_id, lang: prompt.lang, audio_key: audio });
    }
  }

  return <div ref={panelRef} tabIndex={-1} className="panel stack-large">
    {contribution ? <>
      <Submission item={contribution} />
      <div className="line">{(['up', 'down'] as const).map((decision) => <Button key={decision} disabled={locked} variant={decision === 'up' ? 'primary' : 'secondary'}
        onClick={() => vote.mutate({ id: contribution.id, vote: decision })}>{t(decision)}</Button>)}</div>
    </> : prompt ? <form className="stack" onSubmit={send}>
      <blockquote className="border-l-2 border-(--accent) pl-4 text-xl font-semibold" lang={prompt.lang}>{prompt.text}</blockquote>
      {task.type === 'translate' && task.target_lang && <label className="field"><span>{t('translation', { language: common(task.target_lang) })}</span>
        <textarea className="control" lang={task.target_lang} rows={4} value={text} maxLength={500} required disabled={locked} onChange={(event) => setText(event.currentTarget.value)} /></label>}
      {task.type === 'record' && <RecordingControl disabled={locked} onRecorded={setAudio} />}
      <div><Button type="submit" disabled={locked || (task.type === 'translate' ? !text.trim() : !audio)}>{t('send')}</Button></div>
    </form> : <LoadError />}
    {submissionUnavailable ? <p role="alert" className="alert">{t('recordingUnavailable')}</p> : (submit.isError || vote.isError) && <LoadError />}
    {done && <p role="status" className="yumi-sent"><YumiProp prop="letter" loading="eager" />{t(vote.isSuccess ? 'voteSaved' : 'submitted')}</p>}
    <div><Button type="button" variant="secondary" onClick={next} disabled={submit.isPending || vote.isPending}>{t('nextTask')}</Button></div>
  </div>;
}

export function ContributionTaskPage({ kind }: { kind: TaskKind }) {
  const t = useTranslations('contribution');
  const common = useTranslations('common');
  const consent = useConsent();
  const active = !!consent.data?.accepted_version && consent.data.accepted_version === consent.data.current_version;
  const [revision, setRevision] = useState(0);
  const [selectedLanguage, setSelectedLanguage] = useState<TaskLanguage>();
  const firstLanguage = consent.data?.profile.l1_language;
  const profileLanguage = firstLanguage === 'bi' || firstLanguage === 'vi' ? firstLanguage : undefined;
  const recordLanguage = kind === 'record' ? selectedLanguage ?? profileLanguage : undefined;
  const translationNeedsLanguage = kind === 'translate' && !profileLanguage;
  const task = useTask(kind, revision, active && !translationNeedsLanguage && (kind !== 'record' || !!recordLanguage), recordLanguage);

  return <section className="narrow stack-large">
    <div><Link href="/contribute" className="text-link action-link">{common('back')}</Link></div>
    <YumiArtHeader title={t(kind)} detail={t(`${kind}Intro`)} motif="community" />
    {consent.isError ? <LoadError retry={() => void consent.refetch()} /> : !consent.data ? <Loading /> : !active
      ? <Link className="text-link action-link" href="/contribute">{t('consent')}</Link>
      : <>
        {kind === 'record' && <label className="field">
          <span>{t('recordLanguage')}</span>
          <select className="control" value={recordLanguage ?? ''} onChange={(event) => {
            const language = event.currentTarget.value;
            if (language === 'bi' || language === 'vi') setSelectedLanguage(language);
          }}>
            <option value="" disabled>{t('chooseRecordLanguage')}</option>
            <option value="bi">{common('bi')}</option><option value="vi">{common('vi')}</option>
          </select>
        </label>}
        {translationNeedsLanguage ? <p className="panel muted">{t('translationLanguageNeeded')}</p>
          : kind === 'record' && !recordLanguage ? null
          : task.isError ? <LoadError retry={() => void task.refetch()} /> : task.isPending ? <Loading /> : task.data
            ? <TaskForm key={`${kind}:${recordLanguage ?? ''}:${revision}`} task={task.data} autoFocus={revision > 0} next={() => setRevision((value) => value + 1)} />
            : <p className="panel muted">{t('noTask')}</p>}
      </>}
  </section>;
}
