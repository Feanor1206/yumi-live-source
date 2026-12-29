'use client';

import dynamic from 'next/dynamic';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from '@/i18n/navigation';
import { lookupUrl, parseLookup, readLookup, type DictionaryLookup } from '@/features/study/dictionary-location';
import { useCurrentUser } from '@/features/auth/hooks';
import { useDictionary, type Concept, type DictionaryLanguage } from '@/features/study/hooks';
import {
  useDeleteSavedWord,
  useMnemonics,
  useSavedWords,
  useSaveWord,
} from '@/features/study/mnemonic-hooks';
import { formatMnemonicHint, indexMnemonicsByConcept } from '@/features/study/mnemonics';
import { LoadError, Loading } from '@/components/status';
import { Button } from '@/components/ui/button';
import { StudyHeading } from './study-heading';
import { ConceptView } from './concept-view';
import { DictionaryFolios } from './dictionary-folios';
import { DictionaryReadings } from './dictionary-readings';
import { NotebookPrint } from './notebook-heading';
import prints from './notebook-prints.module.css';
import ink from './study-ink.module.css';

const MnemonicEditor = dynamic(() => import('./mnemonic-editor'), { loading: () => <Loading /> });

function extractWordSnapshot(concept: Concept) {
  const bi = concept.expressions.find((entry) => entry.lang === 'bi' && entry.is_primary)
    ?? concept.expressions.find((entry) => entry.lang === 'bi');
  const vi = concept.expressions.find((entry) => entry.lang === 'vi' && entry.is_primary)
    ?? concept.expressions.find((entry) => entry.lang === 'vi');
  if (!bi || !vi) return null;
  return {
    conceptId: concept.concept_id,
    bi: bi.text,
    vi: vi.text,
    glossEn: concept.gloss_en ?? undefined,
    // Recall associates snapshot audio with the Bislama side, not the translation.
    audioUrl: bi.audio[0]?.url,
  };
}

export function DictionaryPage({ initialQuery = '', initialLanguage = '', starterTerms = [], previewCorpus = false }: {
  initialQuery?: string;
  initialLanguage?: DictionaryLanguage;
  starterTerms?: readonly string[];
  previewCorpus?: boolean;
}) {
  const t = useTranslations('study');
  const common = useTranslations('common');
  const vi = useLocale() === 'vi';
  const input = useRef<HTMLInputElement>(null);
  const select = useRef<HTMLSelectElement>(null);
  const outcome = useRef<HTMLDivElement>(null);
  const resultTrigger = useRef<Element | null>(null);
  const [query, setQuery] = useState(() => parseLookup(initialQuery, initialLanguage));
  const results = useDictionary(query.text, query.language);
  const noMatches = Boolean(query.text && results.data?.length === 0 && !results.isError);

  // An activated starter (or recovery button) disappears. Move focus to the
  // resolved lookup, not into a search box that reopens the touch keyboard.
  useEffect(() => {
    if (!resultTrigger.current || results.isPending || !outcome.current) return;
    if (document.activeElement === document.body || document.activeElement === resultTrigger.current) {
      outcome.current.focus();
    }
    resultTrigger.current = null;
  }, [query, results.isPending]);

  // Only committed searches change the URL or query the API. Back/Forward must
  // also restore a previously unsubmitted input and the selected language.
  useEffect(() => {
    function restore() {
      resultTrigger.current = null;
      const lookup = readLookup(window.location.search);
      if (input.current) input.current.value = lookup.text;
      if (select.current) select.current.value = lookup.language;
      setQuery(lookup);
    }
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, []);

  function commit(lookup: DictionaryLookup) {
    if (input.current) input.current.value = lookup.text;
    if (select.current) select.current.value = lookup.language;
    const url = lookupUrl(window.location.href, lookup);
    if (url.href !== window.location.href) window.history.pushState(null, '', url);
    setQuery((current) => current.text === lookup.text && current.language === lookup.language ? current : lookup);
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    resultTrigger.current = null;
    commit(parseLookup(input.current?.value, select.current?.value));
  }

  function newLookup() {
    resultTrigger.current = null;
    commit({ text: '', language: '' });
    input.current?.focus();
  }

  function lookupStarter(term: string) {
    // These entries are Bislama terms. A stale Vietnamese-only filter would hide them.
    resultTrigger.current = document.activeElement;
    commit(parseLookup(term, select.current?.value === 'vi' ? 'bi' : select.current?.value));
  }

  return <section className="stack-large">
    <StudyHeading title={common('dictionary')} detail={t('dictionaryIntro')} />
    <form className="panel dictionary-form" onSubmit={search} role="search" aria-label={common('dictionary')} method="get">
      <label className="field"><span>{t('searchTerm')}</span>
        <input ref={input} className="control" name="q" type="search" enterKeyHint="search" autoCapitalize="none"
          spellCheck={false} maxLength={100} defaultValue={initialQuery} />
      </label>
      <label className="field"><span>{t('searchLanguage')}</span>
        <select ref={select} className="control" name="lang" defaultValue={initialLanguage}>
          <option value="">{t('both')}</option><option value="bi">{common('bi')}</option><option value="vi">{common('vi')}</option>
        </select>
      </label>
      <div className="line"><Button type="submit">{t('search')}</Button>
        {query.text && <Button type="button" variant="plain" onClick={newLookup}>{t('dictionaryNewLookup')}</Button>}
      </div>
    </form>
    {previewCorpus && <aside className={'panel stack ' + prints.aside} aria-label={vi ? 'Kho từ và câu mới' : 'New words and sentences'}>
      <p>{vi ? 'Tra thêm từ vựng và câu ví dụ Bislama–Việt trong kho xem thử.' : 'Find more Bislama–Vietnamese words and example sentences in the preview collection.'}</p>
      {!query.text && <NotebookPrint scene="lexicon" />}
      <Link className="text-link action-link" prefetch={false} href={{
        pathname: '/corpus',
        query: { ...(query.text && { q: query.text }), ...(query.language && { lang: query.language }) },
      }}>
        {query.text
          ? (vi ? 'Tìm cụm này trong kho mới' : 'Look up this phrase in the new collection')
          : (vi ? 'Mở kho từ và câu Bislama mới' : 'Browse the new Bislama words and sentences')}
      </Link>
    </aside>}
    {!!query.text && <div role="region" aria-label={t('dictionaryResultLabel')} ref={outcome} tabIndex={-1} className="stack">
      {results.isError ? <LoadError error={results.error} retry={() => void results.refetch()} /> : results.isPending ? <Loading />
      : results.data.length ? <DictionaryMatches key={JSON.stringify([query.text, query.language])} query={query} initial={results.data} />
      : <div className={'panel stack ' + prints.aside}>
        <p role="status">{t('noMatches')}</p>
        <NotebookPrint scene="trail" />
        {query.language && <div><Button type="button" variant="secondary" onClick={() => {
          resultTrigger.current = document.activeElement;
          commit({ text: query.text, language: '' });
        }}>{t('dictionaryBoth')}</Button></div>}
      </div>}
    </div>}
    {(!query.text || noMatches) && starterTerms.length > 0 && <DictionaryFolios
      label={t('trySearching')} terms={starterTerms} onLookUp={lookupStarter} />}
  </section>;
}

function DictionaryMatches({ query, initial }: { query: DictionaryLookup; initial: Concept[] }) {
  const t = useTranslations('study');
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  return <>
    <div id={listId} className={'stack ' + ink.matches}>
      {expanded ? <ExpandedMatches query={query} initial={initial} /> : <DictionaryResults concepts={initial} term={query.text} />}
    </div>
    {initial.length >= 20 && <div>
      <Button variant="secondary" aria-expanded={expanded} aria-controls={listId}
        onClick={() => setExpanded(!expanded)}>{t(expanded ? 'dictionaryLess' : 'dictionaryMore')}</Button>
    </div>}
  </>;
}

// The API returns at most 50 entries and has no cursor or total.
// Fetch more on demand and keep the first results visible if the request fails.
function ExpandedMatches({ query, initial }: { query: DictionaryLookup; initial: Concept[] }) {
  const t = useTranslations('study');
  const more = useDictionary(query.text, query.language, 50);
  return <>
    <DictionaryResults concepts={more.data ?? initial} term={query.text} />
    {more.isPending && <Loading />}
    {more.isError && <LoadError error={more.error} retry={() => void more.refetch()} />}
    {more.data?.length === 50 && <p className="small muted">{t('dictionaryCap')}</p>}
  </>;
}

function DictionaryResults({ concepts, term }: { concepts: Concept[]; term: string }) {
  const t = useTranslations('study');
  const mnemonicsT = useTranslations('mnemonics');
  const editorIdPrefix = useId();
  const profile = useCurrentUser();
  const user = profile.data;
  // Wait for the profile before choosing a notebook. A signed-in learner could otherwise write to guest storage.
  const notebookReady = !profile.isPending && !profile.isError;
  const [editingConceptId, setEditingConceptId] = useState<string | null>(null);
  const [lastWordActionId, setLastWordActionId] = useState<string | null>(null);
  const savedWordsQuery = useSavedWords(user?.id);
  const saveWord = useSaveWord(user?.id);
  const deleteSavedWord = useDeleteSavedWord(user?.id);
  const mnemonicsQuery = useMnemonics(user?.id);
  const wordMutationError = saveWord.isError || deleteSavedWord.isError;
  const hasInlineWordError = wordMutationError
    && lastWordActionId !== null && concepts.some((concept) => concept.concept_id === lastWordActionId);
  const savedConceptIds = useMemo(
    () => new Set((savedWordsQuery.data ?? []).map((entry) => entry.conceptId)), [savedWordsQuery.data],
  );
  const mnemonicMap = useMemo(() => indexMnemonicsByConcept(mnemonicsQuery.data ?? []), [mnemonicsQuery.data]);

  return <section className="stack">
        <div className="between"><p className="small muted mono-value" role="status">{t('resultsShown', { count: concepts.length })}</p>
          {notebookReady && savedConceptIds.size > 0 && <Link href="/play/recall?source=saved" prefetch={false} className="concept-action-chip">
            {t('dictionaryPractise')}
          </Link>}
        </div>
        {profile.isError && <LoadError error={profile.error} retry={() => void profile.refetch()} />}
        {wordMutationError && !hasInlineWordError && <p role="alert" className="alert small">{mnemonicsT('saveError')}</p>}
        <ul className="panel divide">{concepts.map((concept) => {
          const snapshot = extractWordSnapshot(concept);
          const isSaved = notebookReady && savedConceptIds.has(concept.concept_id);
          const mnemonic = notebookReady ? mnemonicMap.get(concept.concept_id) : undefined;
          const hintPreview = mnemonic ? formatMnemonicHint(mnemonic) : '';
          const isEditing = notebookReady && editingConceptId === concept.concept_id;
          const editorId = `${editorIdPrefix}-${concept.concept_id}`;
          return <li key={concept.concept_id} className="word-list-item stack">
            <ConceptView
              concept={concept}
              showAskYumi
              actions={<>
                {snapshot && (
                  <button type="button" className="concept-action-chip" aria-pressed={isSaved}
                    disabled={!notebookReady || savedWordsQuery.isPending || saveWord.isPending || deleteSavedWord.isPending}
                    onClick={() => {
                      saveWord.reset?.();
                      deleteSavedWord.reset?.();
                      setLastWordActionId(concept.concept_id);
                      if (isSaved) deleteSavedWord.mutate(concept.concept_id);
                      else saveWord.mutate(snapshot);
                    }}>
                    {isSaved ? t('savedToRecall') : t('saveToRecall')}
                  </button>
                )}
                <button type="button" className="concept-action-chip" aria-expanded={isEditing} disabled={!notebookReady || mnemonicsQuery.isPending}
                  aria-controls={isEditing ? editorId : undefined}
                  onClick={() => setEditingConceptId(isEditing ? null : concept.concept_id)}>
                  {mnemonic ? mnemonicsT('edit') : mnemonicsT('add')}
                </button>
              </>}
            />
            <DictionaryReadings concept={concept} term={term} />
            {wordMutationError && lastWordActionId === concept.concept_id && (
              <p role="alert" className="alert small">{mnemonicsT('saveError')}</p>
            )}
            {hintPreview && !isEditing && (
              <p className="mnemonic-preview small"><strong>{mnemonicsT('title')}: </strong>{hintPreview}</p>
            )}
            {isEditing && (
              <div id={editorId}>
                <MnemonicEditor
                  key={user?.id ?? 'guest'}
                  conceptId={concept.concept_id}
                  userId={user?.id}
                  initial={mnemonic}
                  onClose={() => setEditingConceptId(null)}
                />
              </div>
            )}
          </li>;
        })}</ul>
  </section>;
}
