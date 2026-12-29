import './word-of-day.css';
import { LearningPath } from '@/components/learn/learning-path';
import { getFallbackWordOfDay } from '@/features/content/samples';
import { buildIslandCatalog } from '@/features/curriculum/island-catalog';
import { readCorpusLearningPlan } from '@/features/curriculum/corpus-learning-server';
import { corpusPreviewForRequest } from '@/features/curriculum/preview-corpus-request';
import type { AppLocale } from '@/i18n/routing';

export const dynamic = 'force-dynamic';

export default async function LearningPathPage({ params }: { params: Promise<{ locale: AppLocale }> }) {
  const [{ locale }, showPractice] = await Promise.all([params, corpusPreviewForRequest()]);
  const plan = showPractice ? await readCorpusLearningPlan() : null;
  // The interactive map needs only visible metadata; do not serialize source rows or the topic index.
  const practiceIslands = plan ? buildIslandCatalog(plan.topics, locale).map(({ slug, title, subtitle, href, asset }) => (
    { slug, title, subtitle, href, asset }
  )) : [];
  return <LearningPath fallbackWord={getFallbackWordOfDay(locale)} practiceIslands={practiceIslands} />;
}
