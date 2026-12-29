'use client';

import dynamic from 'next/dynamic';
import { useFormatter, useTranslations } from 'next-intl';
import { useId, useMemo, useState } from 'react';
import { Link } from '@/i18n/navigation';
import { useCurrentUser } from '@/features/auth/hooks';
import { flattenWordPages, useMyWords } from '@/features/study/hooks';
import {
  classifyWordMastery,
  filterWordsByMastery,
  summarizeMastery,
  WEAK_SKILL_THRESHOLD,
  type MasteryFilter,
} from '@/features/study/mastery';
import { useMnemonics } from '@/features/study/mnemonic-hooks';
import { formatMnemonicHint, indexMnemonicsByConcept } from '@/features/study/mnemonics';
import { LoadError, Loading } from '@/components/status';
import { Button } from '@/components/ui/button';
import { NotebookHeading } from './notebook-heading';
import ink from './study-ink.module.css';
import { YumiChatLink } from '@/components/yumi/yumi-chat-link';
import { ConceptView } from './concept-view';

const MnemonicEditor = dynamic(() => import('./mnemonic-editor'), { loading: () => <Loading /> });

type CoverMode = 'off' | 'bi' | 'vi';

function recallSourceForFilter(filter: MasteryFilter): 'gap' | 'leeches' | 'weak' {
  if (filter === 'gap') return 'gap';
  if (filter === 'leech') return 'leeches';
  return 'weak';
}

export function WordsPage() {
  const t = useTranslations('study');
  const common = useTranslations('common');
  const learn = useTranslations('learn');
  const mnemonicsT = useTranslations('mnemonics');
  const format = useFormatter();
  const editorIdPrefix = useId();
  const [sort, setSort] = useState<'weakest' | 'recent'>('weakest');
  const [cover, setCover] = useState<CoverMode>('off');
  const [filter, setFilter] = useState<MasteryFilter>('all');
  const [editingConceptId, setEditingConceptId] = useState<string | null>(null);
  const [openedAt] = useState(Date.now);

  const user = useCurrentUser();
  const course = user.data?.active_course_id ?? null;
  const words = useMyWords(course, sort);
  const mnemonicsQuery = useMnemonics(user.data?.id);

  const { items: allItems, conceptById } = useMemo(
    () => flattenWordPages(words.data?.pages),
    [words.data?.pages],
  );

  const mnemonicMap = useMemo(
    () => indexMnemonicsByConcept(mnemonicsQuery.data ?? []),
    [mnemonicsQuery.data],
  );
  const mnemonicIds = useMemo(() => new Set(mnemonicMap.keys()), [mnemonicMap]);
  const summary = useMemo(() => summarizeMastery(allItems, openedAt), [allItems, openedAt]);
  const hookCount = useMemo(
    () => allItems.filter((item) => mnemonicIds.has(item.concept_id)).length,
    [allItems, mnemonicIds],
  );
  const filteredItems = useMemo(
    () => filterWordsByMastery(allItems, filter, mnemonicIds, openedAt),
    [allItems, filter, mnemonicIds, openedAt],
  );

  const coverLang = cover === 'off' ? null : cover;

  return <section className="stack-large words-page">
    <NotebookHeading title={common('words')} detail={t('wordsIntro')} scene="pressed">
      {course && <div className="line">
        <Button asChild variant={allItems.length > 0 ? 'primary' : 'secondary'}>
          <Link href={`/play/recall?source=${recallSourceForFilter(filter)}`} prefetch={false}>{t('drillThese')}</Link>
        </Button>
        <Button asChild variant="secondary">
          <YumiChatLink href="/assistant?mode=coach" mode="coach">{common('openCoach')}</YumiChatLink>
        </Button>
      </div>}
    </NotebookHeading>
    {!course ? <Link href="/onboarding" className="text-link action-link">{t('chooseCourse')}</Link> : <>
      <div className="panel words-controls">
        <div className="between words-toolbar">
          <label className="words-sort-field"><span>{t('sort')}</span>
            <select className="control" value={sort} onChange={(event) => setSort(event.currentTarget.value === 'recent' ? 'recent' : 'weakest')}>
              <option value="weakest">{t('weakest')}</option><option value="recent">{t('recent')}</option>
            </select>
          </label>
          {allItems.length > 0 && <p className="small muted mono-value words-count" role="status">{learn('items', { count: filteredItems.length })}</p>}
        </div>

        <div className="words-control-group">
          <span className="small muted">{t('coverLabel')}</span>
          <div className="words-segmented" role="group" aria-label={t('coverLabel')}>
            <button type="button" aria-pressed={cover === 'off'} onClick={() => setCover('off')}>{t('coverOff')}</button>
            <button type="button" aria-pressed={cover === 'bi'} onClick={() => setCover('bi')}>{t('coverBi')}</button>
            <button type="button" aria-pressed={cover === 'vi'} onClick={() => setCover('vi')}>{t('coverVi')}</button>
          </div>
        </div>

        {allItems.length > 0 && <div className="words-control-group">
          <span className="small muted">{t('filterLabel')}</span>
          <div className="words-segmented mono-value" role="group" aria-label={t('filterLabel')}>
            <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
              {t('filterAll', { count: summary.total })}
            </button>
            <button type="button" aria-pressed={filter === 'gap'} onClick={() => setFilter('gap')}>
              {t('filterGap', { count: summary.gapCount })}
            </button>
            <button type="button" aria-pressed={filter === 'leech'} onClick={() => setFilter('leech')}>
              {t('filterLeech', { count: summary.leechCount })}
            </button>
            <button type="button" aria-pressed={filter === 'mnemonic'} onClick={() => setFilter('mnemonic')}>
              {t('filterHook', { count: hookCount })}
            </button>
            <button type="button" aria-pressed={filter === 'mature'} onClick={() => setFilter('mature')}>
              {t('filterMature', { count: summary.matureCount })}
            </button>
          </div>
        </div>}
      </div>

      {words.isError ? <LoadError retry={() => void words.refetch()} /> : words.isPending ? <Loading />
        : !allItems.length ? <div className="panel stack study-empty-panel">
          <p className="muted">{t('nothingLearned')}</p>
          <div><Button asChild><Link href="/learn">{t('emptyWordsCta')}</Link></Button></div>
        </div>
        : !filteredItems.length ? <p className="panel muted">{t('noFilteredWords')}</p>
        : <ul className={'panel divide ' + ink.recall}>{filteredItems.map((item) => {
          const concept = conceptById.get(item.concept_id);
          if (!concept) return null;
          const mastery = classifyWordMastery(item, openedAt);
          const mnemonic = mnemonicMap.get(item.concept_id);
          const hintPreview = mnemonic ? formatMnemonicHint(mnemonic) : '';
          const isEditing = editingConceptId === item.concept_id;
          const editorId = `${editorIdPrefix}-${item.concept_id}`;

          return <li key={item.concept_id} className="word-list-item stack">
            <ConceptView
              key={`${item.concept_id}:${cover}`}
              concept={concept}
              coverLang={coverLang}
              showAskYumi
              actions={
                <button
                  type="button"
                  className="concept-action-chip"
                  aria-expanded={isEditing}
                  aria-controls={isEditing ? editorId : undefined}
                  onClick={() => setEditingConceptId(isEditing ? null : item.concept_id)}
                >
                  {mnemonic ? mnemonicsT('edit') : mnemonicsT('add')}
                </button>
              }
            />
            <div className="word-mastery-footer">
              <ul className="word-skill-chips">
                {item.skills.map((skill) => {
                  const weak = skill.retrievability < WEAK_SKILL_THRESHOLD;
                  return <li className={weak ? 'chip chip-weak mono-value' : 'chip mono-value'} data-strength={weak ? 'weak' : 'strong'} key={skill.skill}>
                    {t(skill.skill)}{' · '}{format.number(skill.retrievability, { style: 'percent' })}
                  </li>;
                })}
                {mastery.hasProductiveGap && <li className="chip chip-gap">{t('gapBadge')}</li>}
                {mastery.isLeech && <li className="chip chip-leech">{t('leechBadge')}</li>}
                {mastery.isMature && <li className="chip">{t('matureBadge')}</li>}
              </ul>
              <div className="word-mastery-meta small muted mono-value">
                <span>{t('stabilityDays', { days: Math.max(0, Math.round(mastery.minStabilityDays)) })}</span>
                <span aria-hidden="true">·</span>
                <span>{t('repsCount', { count: mastery.totalReps })}</span>
                {mastery.totalLapses > 0 && <>
                  <span aria-hidden="true">·</span>
                  <span>{t('lapsesCount', { count: mastery.totalLapses })}</span>
                </>}
              </div>
            </div>
            {mastery.isLeech && !mnemonic && !isEditing && (
              <p className="small muted">{mnemonicsT('leechTip')}</p>
            )}
            {hintPreview && !isEditing && (
              <p className="mnemonic-preview small"><strong>{mnemonicsT('title')}: </strong>{hintPreview}</p>
            )}
            {isEditing && (
              <div id={editorId}>
                <MnemonicEditor
                  conceptId={item.concept_id}
                  userId={user.data?.id}
                  initial={mnemonic}
                  onClose={() => setEditingConceptId(null)}
                />
              </div>
            )}
          </li>;
        })}</ul>}
      {words.hasNextPage && <div><Button variant="secondary" disabled={words.isFetchingNextPage} onClick={() => void words.fetchNextPage()}>{t('more')}</Button></div>}
    </>}
  </section>;
}
