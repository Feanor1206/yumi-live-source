import { AppProviders } from '@/components/app-providers';
import { AppShell } from '@/components/auth/app-shell';
import { AssistantPage } from '@/components/assistant/assistant-page';
import { maxQuestionLength, type AssistantMode } from '@/features/assistant/types';
import type { AppLocale } from '@/i18n/routing';
import './assistant.css';

function parseMode(value: string | string[] | undefined): AssistantMode {
  if (value === 'coach' || value === 'quiz') return value;
  return 'ask';
}

export default async function PublicAssistant({ params, searchParams }: {
  params: Promise<{ locale: AppLocale }>;
  searchParams: Promise<{ q?: string | string[]; mode?: string | string[] }>;
}) {
  const [{ locale }, resolvedSearch] = await Promise.all([params, searchParams]);
  const initialQuery = typeof resolvedSearch.q === 'string'
    ? resolvedSearch.q.trim().slice(0, maxQuestionLength)
    : '';
  const initialMode = parseMode(resolvedSearch.mode);

  return <AppProviders>
    <AppShell allowGuests>
      <AssistantPage key={`${initialMode}:${initialQuery}`} locale={locale} initialQuery={initialQuery} initialMode={initialMode} />
    </AppShell>
  </AppProviders>;
}
