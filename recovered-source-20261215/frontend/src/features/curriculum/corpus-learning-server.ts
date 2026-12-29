import 'server-only';

import { buildLearningPlan } from './corpus-learning-plan';
import { readPreviewCorpusEntries } from './preview-corpus';

let cachedEntries: Awaited<ReturnType<typeof readPreviewCorpusEntries>>;
let cachedPlan: ReturnType<typeof buildLearningPlan>;

export async function readCorpusLearningPlan() {
  const entries = await readPreviewCorpusEntries();
  if (!entries) return null;
  if (entries !== cachedEntries) {
    cachedPlan = buildLearningPlan(entries);
    cachedEntries = entries;
  }
  return cachedPlan;
}
