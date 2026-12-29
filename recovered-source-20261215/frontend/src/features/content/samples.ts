import type { components as Content } from '@/api/generated/content';
import { collectPairs, type Pair } from '@/features/play/memory';
import fixture from '@/mocks/sample-import.json';

type BundleConcept = Content['schemas']['BundleConcept'];
type Lang = Content['schemas']['Lang'];

export type SampleWordEntry = {
  word: string;
  meaning: string;
  lang: 'bi' | 'vi';
  meaningLang: 'bi' | 'vi' | 'en';
  audioUrl?: string;
};

const publishedConcepts = fixture.concepts.filter((concept) => concept.status === 'published');

function capitalize(value: string) {
  return value ? value[0].toUpperCase() + value.slice(1) : value;
}

function toConceptKind(value: string): BundleConcept['kind'] {
  if (value === 'phrase' || value === 'sentence') return value;
  return 'word';
}

function toLang(value: string): Lang {
  return value === 'vi' ? 'vi' : 'bi';
}

function starterUuid(counter: number): string {
  return `018f0000-0000-7000-8000-${counter.toString(16).padStart(12, '0')}`;
}

let cachedStarterConcepts: BundleConcept[] | null = null;

export function getStarterConcepts(): BundleConcept[] {
  cachedStarterConcepts ??= buildStarterConcepts();
  return cachedStarterConcepts.map((concept) => ({ ...concept }));
}

function buildStarterConcepts(): BundleConcept[] {
  let counter = 0;
  const byExternalId = new Map<string, BundleConcept>();

  for (const concept of publishedConcepts) {
    counter += 1;
    const conceptId = starterUuid(counter);
    const expressions = concept.expressions.map((expression) => {
      counter += 1;
      return {
        expression_id: starterUuid(counter),
        lang: toLang(expression.lang),
        text: expression.text,
        is_primary: Boolean(expression.is_primary),
        accepted_variants: 'accepted_variants' in expression && Array.isArray(expression.accepted_variants)
          ? [...expression.accepted_variants]
          : [],
        tokens: 'tokens' in expression && Array.isArray(expression.tokens) ? [...expression.tokens] : null,
        audio: [],
      };
    });

    byExternalId.set(concept.external_id, {
      concept_id: conceptId,
      kind: toConceptKind(concept.kind),
      level: concept.level ?? 1,
      pos: 'pos' in concept ? concept.pos ?? null : null,
      gloss_en: concept.gloss_en ?? null,
      expressions,
    });
  }

  // A link can point to a later entry, so assign all IDs before resolving links.
  for (const concept of publishedConcepts) {
    if (!('links' in concept) || !Array.isArray(concept.links)) continue;
    const built = byExternalId.get(concept.external_id);
    if (!built) continue;
    const linkedIds = concept.links
      .map((externalId) => byExternalId.get(externalId)?.concept_id)
      .filter((id): id is string => typeof id === 'string');
    if (linkedIds.length) built.linked_concept_ids = linkedIds;
  }

  return [...byExternalId.values()];
}

type Expressions = (typeof publishedConcepts)[number]['expressions'];

function primaryText(expressions: Expressions, lang: 'bi' | 'vi') {
  return expressions.find((item) => item.lang === lang && item.is_primary)?.text;
}

export function getLandingGreeting(): { bi: string; vi: string } | null {
  const expressions = publishedConcepts.find((concept) => concept.external_id === 'greet.halo')?.expressions ?? [];
  const bi = primaryText(expressions, 'bi');
  const vi = primaryText(expressions, 'vi');
  return bi && vi ? { bi, vi } : null;
}

export function getFallbackWordOfDay(locale: string): SampleWordEntry {
  const sample = publishedConcepts.find((item) => item.external_id === 'greet.tankyu_tumas') ?? publishedConcepts[0];
  const bi = primaryText(sample?.expressions ?? [], 'bi') ?? '';
  const vi = primaryText(sample?.expressions ?? [], 'vi') ?? '';
  const english = locale === 'en' && !!sample?.gloss_en;
  return {
    word: capitalize(bi),
    meaning: capitalize(english ? sample.gloss_en : vi),
    lang: 'bi',
    meaningLang: english ? 'en' : 'vi',
  };
}

export function getMemoryStarterPairs(): Pair[] {
  return collectPairs(publishedConcepts.map(({ external_id, expressions }) => ({ id: external_id, expressions })));
}

const dictionaryStarterCandidates = ['halo', 'tankyu tumas', 'wota', 'kakae'] as const;

// The home page only needs four pairs. Read the sample directly to avoid building every lesson.
export function getLandingNotebookEntries(): { bi: string; vi: string }[] {
  const wanted = new Set<string>(dictionaryStarterCandidates);
  const paired = new Map<string, string>();
  for (const { expressions } of publishedConcepts) {
    const bi = primaryText(expressions, 'bi');
    if (!bi || !wanted.has(bi) || paired.has(bi)) continue;
    const vi = primaryText(expressions, 'vi');
    if (vi) paired.set(bi, vi);
    if (paired.size === wanted.size) break;
  }
  return dictionaryStarterCandidates.flatMap((bi) => {
    const vi = paired.get(bi);
    return vi ? [{ bi, vi }] : [];
  });
}

export function getDictionaryStarterTerms(): readonly string[] {
  const available = new Set(
    publishedConcepts.flatMap((concept) =>
      concept.expressions.filter((item) => item.lang === 'bi' && item.is_primary).map((item) => item.text),
    ),
  );
  return dictionaryStarterCandidates.filter((term) => available.has(term));
}
