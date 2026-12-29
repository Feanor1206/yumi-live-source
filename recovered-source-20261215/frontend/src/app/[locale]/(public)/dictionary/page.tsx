import './study.css';
import { corpusPreviewForRequest } from '@/features/curriculum/preview-corpus-request';
import { AppProviders } from '@/components/app-providers';
import { AppShell } from '@/components/auth/app-shell';
import { DictionaryPage } from '@/components/study/dictionary-page';
import { parseLookup } from '@/features/study/dictionary-location';
import { getDictionaryStarterTerms } from '@/features/content/samples';

export default async function PublicDictionary({ searchParams }: {
  searchParams: Promise<{ q?: string | string[]; lang?: string | string[] }>;
}) {
  const [{ q, lang }, showCorpus] = await Promise.all([searchParams, corpusPreviewForRequest()]);
  const { text, language } = parseLookup(q, lang);
  return <AppProviders>
    <AppShell allowGuests>
      <DictionaryPage key={JSON.stringify([text, language])} initialQuery={text} initialLanguage={language} previewCorpus={showCorpus} starterTerms={getDictionaryStarterTerms()} />
    </AppShell>
  </AppProviders>;
}
