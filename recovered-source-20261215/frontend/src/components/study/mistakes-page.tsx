'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useRef, useState, type RefObject } from 'react';
import { useCurrentUser } from '@/features/auth/hooks';
import { useMistakes } from '@/features/mistakes/hooks';
import { weeklyMistakeRound, type Mistake, type MistakeCategory } from '@/features/mistakes/mistakes';
import { Link } from '@/i18n/navigation';
import { LoadError, Loading } from '@/components/status';
import { Button } from '@/components/ui/button';
import { ArrowLeftIcon } from '@/components/ui/icons';
import { NotebookHeading } from './notebook-heading';
import { YumiChatLink } from '@/components/yumi/yumi-chat-link';
import { MistakeRound, type MistakePracticeRound } from './mistake-round';

const pageSize = 25;
const mistakeCategories = ['diacritics', 'wordOrder', 'wordChoice', 'spelling', 'pronunciation', 'other'] as const satisfies readonly MistakeCategory[];

function MistakeEntry({ entry }: { entry: Mistake }) {
  const t = useTranslations('mistakes');
  const player = useTranslations('player');
  const format = useFormatter();
  return <li className="stack mistake-entry">
    <div className="between">
      <div className="line">
        <strong className="chip">{t(entry.category)}</strong>
        <span className="small muted">{player(entry.verdict)}</span>
      </div>
      <time className="small muted" dateTime={new Date(entry.recordedAt).toISOString()}>
        {format.dateTime(new Date(entry.recordedAt), { month: 'short', day: 'numeric', year: 'numeric' })}
      </time>
    </div>
    {entry.corrections.length ? entry.corrections.map(({ cue, answer, audioUrl }, index) => (
      <div className="stack mistake-correction" key={index}>
        {cue && cue !== answer && <p lang={entry.promptLang}>{cue}</p>}
        <p><span className="small muted">{player('correctAnswer')} </span><strong lang={entry.answerLang}>{answer}</strong></p>
        {audioUrl && <audio controls preload="none" src={audioUrl} aria-label={player('listen')} />}
      </div>
    )) : <p>{player(entry.type)}</p>}
  </li>;
}

function Notebook({ userId, courseId, title }: { userId: string; courseId: string; title: RefObject<HTMLHeadingElement | null> }) {
  const t = useTranslations('mistakes');
  const player = useTranslations('player');
  const study = useTranslations('study');
  const [openedAt] = useState(Date.now);
  const [filter, setFilter] = useState<MistakeCategory | 'all'>('all');
  const [limit, setLimit] = useState(pageSize);
  const [round, setRound] = useState<MistakePracticeRound | null>(null);
  const saved = useMistakes(userId, courseId);

  if (round) return <MistakeRound round={round} userId={userId} exit={() => { setRound(null); title.current?.focus(); }} />;
  if (saved.isError) return <LoadError retry={() => void saved.refetch()} />;
  if (!saved.data) return <Loading />;

  const entries = saved.data;
  if (!entries.length) return <div className="panel stack">
    <h2>{t('empty')}</h2>
    <p>{t('emptyNote')}</p>
    <div><Button asChild><Link href="/learn">{player('backToPath')}</Link></Button></div>
  </div>;

  const weekly = weeklyMistakeRound(entries, openedAt);
  const categories = [...new Set(entries.map(({ category }) => category))];
  const visible = filter === 'all' ? entries : entries.filter(({ category }) => category === filter);
  return <>
    <section className="panel stack mistake-week" aria-labelledby="mistake-week-heading">
      <h2 id="mistake-week-heading">{t('weekly')}</h2>
      {weekly ? <>
        <p>{t('focus')}{' · '}<strong>{t(weekly.category)}</strong></p>
        <div className="line">
          <Button onClick={() => setRound(weekly)}>{t('start', { count: weekly.cards.length })}</Button>
          <Button asChild variant="secondary"><YumiChatLink href="/assistant?mode=coach" mode="coach">{t('openCoach')}</YumiChatLink></Button>
        </div>
      </> : <>
        <p>{t('nothingThisWeek')}</p>
        <div><Button asChild variant="secondary"><YumiChatLink href="/assistant?mode=coach" mode="coach">{t('openCoach')}</YumiChatLink></Button></div>
      </>}
    </section>
    <section className="stack" aria-labelledby="saved-mistakes-heading">
      <div className="between">
        <h2 id="saved-mistakes-heading">{t('saved')}</h2>
        <label className="field">
          <span>{t('filter')}</span>
          <select className="control" value={filter} onChange={(event) => {
            const value = event.currentTarget.value;
            setFilter(mistakeCategories.find((category) => category === value) ?? 'all');
            setLimit(pageSize);
          }}>
            <option value="all">{t('all')}</option>
            {categories.map((category) => <option key={category} value={category}>{t(category)}</option>)}
          </select>
        </label>
      </div>
      <ul className="panel divide" aria-label={t('saved')}>
        {visible.slice(0, limit).map((entry) => <MistakeEntry key={entry.sessionId + '/' + entry.exerciseId} entry={entry} />)}
      </ul>
      {visible.length > limit && <div><Button variant="secondary" onClick={() => setLimit(limit + pageSize)}>{study('more')}</Button></div>}
    </section>
  </>;
}

export function MistakesPage() {
  const t = useTranslations('mistakes');
  const common = useTranslations('common');
  const study = useTranslations('study');
  const { data: user } = useCurrentUser();
  const courseId = user?.active_course_id;
  const title = useRef<HTMLHeadingElement>(null);

  return <div className="mistake-notebook stack-large">
    <div>
      <Link href="/review" className="text-link action-link back-link">
        <ArrowLeftIcon width={16} height={16} />
        <span>{common('review')}</span>
      </Link>
    </div>
    <NotebookHeading title={t('title')} detail={t('description')} headingRef={title} scene="revision" />
    {user && courseId ? <Notebook key={user.id + '/' + courseId} userId={user.id} courseId={courseId} title={title} />
      : <Link href="/onboarding" className="text-link action-link">{study('chooseCourse')}</Link>}
  </div>;
}
