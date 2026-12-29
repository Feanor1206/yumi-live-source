import type { components as Content } from '@/api/generated/content';
import { getStarterConcepts } from '@/features/content/samples';
import {
  collectAcceptedAnswers,
  normalize,
  type GradeLang,
} from '@/features/grading/grade';
import { compoundDeck } from '@/features/play/compound-deck';
import { APICS_SENTENCE_BASE, deterministicOrder, primaryExpression } from '@/features/play/deck-utils';
import { shuffle } from '@/features/play/shuffle';
import type { WordStrength } from '@/features/study/mastery';
import type { AppLocale } from '@/i18n/routing';
import type { CompoundMatch, DictionaryMatch } from './types';

type BundleConcept = Content['schemas']['BundleConcept'];

export type SocraticDeckSource = 'weak' | 'starter' | 'compounds';

export type SocraticMorphemeHint = {
  word: string;
  meaning: string;
};

export type SocraticItem = {
  id: string;
  conceptId?: string;
  source: SocraticDeckSource;
  prompt: string;
  promptLang: 'bi' | 'vi' | 'en';
  promptGlossEn?: string;
  answer: string;
  answerLang: GradeLang;
  accepted: string[];
  audioUrl?: string;
  morphemeParts?: SocraticMorphemeHint[];
  explanation?: string;
  sourceUrl?: string;
  sourceLabel?: string;
  distractors: string[];
};

export type SocraticSeed =
  | { kind: 'dictionary'; match: DictionaryMatch }
  | { kind: 'compound'; match: CompoundMatch };

export type BuildMicroQuizOptions = {
  source?: SocraticDeckSource;
  learnerLang?: GradeLang;
  targetLang?: GradeLang;
  locale?: AppLocale;
  weakestWords?: readonly WordStrength[];
  concepts?: readonly BundleConcept[];
  seed?: SocraticSeed | null;
  limit?: number;
  shuffleFn?: <T>(entries: readonly T[]) => T[];
};

function collectDistractors(
  answer: string,
  accepted: readonly string[],
  answerLang: GradeLang,
  pool: readonly string[],
  seedKey: string,
): string[] {
  const blocked = new Set<string>([
    normalize(answer, answerLang),
    ...accepted.map((entry) => normalize(entry, answerLang)),
  ]);
  const seen = new Set<string>();
  const candidates: string[] = [];

  for (const candidate of pool) {
    const trimmed = candidate.trim();
    const norm = normalize(trimmed, answerLang);
    if (!trimmed || !norm || blocked.has(norm) || seen.has(norm)) continue;
    seen.add(norm);
    candidates.push(trimmed);
  }

  return deterministicOrder(candidates, seedKey).slice(0, 2);
}

function conceptToSocraticItem(
  concept: BundleConcept,
  source: SocraticDeckSource,
  learnerLang: GradeLang,
  targetLang: GradeLang,
  allConceptsById: ReadonlyMap<string, BundleConcept>,
  distractorPool: readonly string[],
): SocraticItem | null {
  const promptExpr = primaryExpression(concept, learnerLang);
  const answerExpr = primaryExpression(concept, targetLang);
  if (!promptExpr?.text || !answerExpr?.text) return null;

  const accepted = collectAcceptedAnswers(concept, targetLang);
  const effectiveAccepted = accepted.length ? accepted : [answerExpr.text];
  const audioUrl = answerExpr.audio[0]?.url ?? promptExpr.audio[0]?.url;

  const linkedParts: SocraticMorphemeHint[] = [];
  for (const linkedId of concept.linked_concept_ids ?? []) {
    const linked = allConceptsById.get(linkedId);
    if (!linked) continue;
    const bi = primaryExpression(linked, 'bi')?.text;
    const vi = primaryExpression(linked, 'vi')?.text;
    if (bi && vi) {
      linkedParts.push({
        word: targetLang === 'bi' ? bi : vi,
        meaning: targetLang === 'bi' ? vi : bi,
      });
    }
  }

  return {
    id: `${source}:${concept.concept_id}`,
    conceptId: concept.concept_id,
    source,
    prompt: promptExpr.text,
    promptLang: learnerLang,
    ...(concept.gloss_en ? { promptGlossEn: concept.gloss_en } : {}),
    answer: answerExpr.text,
    answerLang: targetLang,
    accepted: effectiveAccepted,
    ...(audioUrl ? { audioUrl } : {}),
    ...(linkedParts.length ? { morphemeParts: linkedParts } : {}),
    distractors: collectDistractors(answerExpr.text, effectiveAccepted, targetLang, distractorPool, concept.concept_id),
  };
}

function seedToSocraticItem(
  seed: SocraticSeed,
  learnerLang: GradeLang,
  targetLang: GradeLang,
  locale: AppLocale,
  vocabDistractors: readonly string[],
  compoundDistractors: readonly string[],
): SocraticItem {
  if (seed.kind === 'compound') {
    const { match } = seed;
    return {
      id: `seed:compound:${match.source}`,
      source: 'compounds',
      prompt: match.meaning,
      promptLang: locale,
      promptGlossEn: match.meaningEn,
      answer: match.word,
      answerLang: 'bi',
      accepted: [match.word],
      morphemeParts: match.parts,
      explanation: match.explanation,
      sourceUrl: match.sourceUrl,
      sourceLabel: `APiCS ${match.source}`,
      distractors: collectDistractors(match.word, [match.word], 'bi', compoundDistractors, match.source),
    };
  }

  const { match } = seed;
  const prompt = learnerLang === 'bi' ? match.bi : match.vi;
  const answer = targetLang === 'bi' ? match.bi : match.vi;
  const variants = targetLang === 'bi' ? (match.biVariants ?? []) : (match.viVariants ?? []);
  const accepted = [...new Set([answer, ...variants])];
  const audioUrl = targetLang === 'bi'
    ? (match.biAudioUrl ?? match.viAudioUrl)
    : (match.viAudioUrl ?? match.biAudioUrl);
  const morphemeParts = match.linkedParts?.map((part) => ({
    word: targetLang === 'bi' ? part.bi : part.vi,
    meaning: targetLang === 'bi' ? part.vi : part.bi,
  }));

  return {
    id: `seed:dictionary:${match.id}`,
    conceptId: match.id,
    source: 'starter',
    prompt,
    promptLang: learnerLang,
    ...(match.en ? { promptGlossEn: match.en } : {}),
    answer,
    answerLang: targetLang,
    accepted,
    ...(audioUrl ? { audioUrl } : {}),
    ...(morphemeParts?.length ? { morphemeParts } : {}),
    distractors: collectDistractors(answer, accepted, targetLang, vocabDistractors, match.id),
  };
}

export function buildMicroQuizDeck(options: BuildMicroQuizOptions = {}): SocraticItem[] {
  const learnerLang: GradeLang = options.learnerLang ?? 'vi';
  const targetLang: GradeLang = options.targetLang ?? (learnerLang === 'vi' ? 'bi' : 'vi');
  const locale: AppLocale = options.locale ?? 'vi';
  const limit = Math.max(1, options.limit ?? 5);
  const shuffleFn = options.shuffleFn ?? shuffle;

  const starterConcepts = getStarterConcepts();
  const userConcepts = options.concepts ?? [];
  const allConcepts = [...userConcepts, ...starterConcepts];
  const allConceptsById = new Map<string, BundleConcept>();
  for (const concept of allConcepts) {
    if (!allConceptsById.has(concept.concept_id)) {
      allConceptsById.set(concept.concept_id, concept);
    }
  }

  const vocabDistractorPool = allConcepts.flatMap((concept) => {
    const expr = primaryExpression(concept, targetLang);
    return expr?.text ? [expr.text] : [];
  });
  const compoundWordPool = compoundDeck.map((entry) => entry.word);

  const items: SocraticItem[] = [];
  const seenAnswers = new Set<string>();

  const pushUnique = (item: SocraticItem | null) => {
    if (!item || items.length >= limit) return;
    const key = `${item.answerLang}:${normalize(item.answer, item.answerLang)}`;
    if (seenAnswers.has(key)) return;
    seenAnswers.add(key);
    items.push(item);
  };

  if (options.seed) {
    pushUnique(
      seedToSocraticItem(options.seed, learnerLang, targetLang, locale, vocabDistractorPool, compoundWordPool),
    );
  }

  const weakestWords = options.weakestWords ?? [];
  const resolvedSource: SocraticDeckSource = options.source
    ?? (weakestWords.length && userConcepts.length ? 'weak' : 'starter');

  if (resolvedSource === 'compounds') {
    for (const entry of shuffleFn(compoundDeck)) {
      pushUnique({
        id: `compounds:${entry.source}`,
        source: 'compounds',
        prompt: entry.meaning[locale],
        promptLang: locale,
        promptGlossEn: entry.meaning.en,
        answer: entry.word,
        answerLang: 'bi',
        accepted: [entry.word],
        morphemeParts: entry.parts.map((part) => ({ word: part.word, meaning: part.meaning[locale] })),
        explanation: entry.explanation[locale],
        sourceUrl: `${APICS_SENTENCE_BASE}${entry.source}`,
        sourceLabel: `APiCS ${entry.source}`,
        distractors: collectDistractors(entry.word, [entry.word], 'bi', compoundWordPool, entry.source),
      });
    }
    return items;
  }

  if (resolvedSource === 'weak' && weakestWords.length) {
    for (const word of weakestWords) {
      const concept = allConceptsById.get(word.concept_id);
      if (!concept) continue;
      pushUnique(
        conceptToSocraticItem(concept, 'weak', learnerLang, targetLang, allConceptsById, vocabDistractorPool),
      );
    }
  }

  if (items.length < limit) {
    for (const concept of shuffleFn(starterConcepts)) {
      pushUnique(
        conceptToSocraticItem(concept, 'starter', learnerLang, targetLang, allConceptsById, vocabDistractorPool),
      );
    }
  }

  return items;
}
