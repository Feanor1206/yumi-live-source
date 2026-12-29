import createClient from 'openapi-fetch';
import { developmentGateway } from '@/api/config';
import type { components, paths } from '@/api/generated/content';
import { compoundDeck } from '@/features/play/compound-deck';
import { APICS_SENTENCE_BASE } from '@/features/play/deck-utils';
import type { AppLocale } from '@/i18n/routing';
import { guides } from './guides';
import { foldText } from './text';
import type { AssistantSource, CompoundMatch, DictionaryMatch, LinkedConceptPart } from './types';

export type GuideEvidence = AssistantSource & { text: string };

type Concept = components['schemas']['BundleConcept'];

const stopWords = new Set('a an and are can do for how i in is me my of that the to what where who with you your ban cach cho co cua da dau duoc gi la lam minh muon nao nhung o toi trong va'.split(' '));

function terms(text: string) {
  return foldText(text).split(' ').filter((word) => word && !stopWords.has(word));
}

const index = guides.map((guide) => {
  const phrases = guide.keywords.map(foldText);
  const words = phrases.flatMap(terms);
  return { guide, phrases, words };
});
const averageLength = index.reduce((sum, doc) => sum + doc.words.length, 0) / index.length;

export function findGuides(question: string, locale: AppLocale): GuideEvidence[] {
  const query = [...new Set(terms(question))];
  const folded = foldText(question);
  const weights = query.map((term) => {
    const frequency = index.filter((doc) => doc.words.includes(term)).length;
    return Math.log(1 + (index.length - frequency + .5) / (frequency + .5));
  });

  return index.flatMap(({ guide, phrases, words }) => {
    const matches = query.filter((term) => words.includes(term)).length;
    const phraseMatch = phrases.some((phrase) => folded === phrase ||
      (phrase.includes(' ') && ` ${folded} `.includes(` ${phrase} `)) ||
      (query.length === 1 && phrase === query[0]));
    if (!phraseMatch && (matches < 2 || matches * 2 < query.length)) return [];

    const lengthPenalty = 1.2 * (.25 + .75 * words.length / averageLength);
    const score = query.reduce((sum, term, i) => {
      const frequency = words.filter((word) => word === term).length;
      return sum + weights[i] * (frequency * 2.2) / (frequency + lengthPenalty);
    }, phraseMatch ? 4 : 0);
    return [{ evidence: { id: guide.id, href: guide.href, ...guide[locale] }, score }];
  }).sort((a, b) => b.score - a.score).slice(0, 3).map(({ evidence }) => evidence);
}

const openings = ['cho minh hoi', 'cho toi hoi', 'minh muon', 'toi muon', 'can you', 'i want to', 'please'];
const prefixes = ['how do you say', 'how to say', 'break down', 'translate', 'what does', 'what is', 'whats', 'split',
  'phan tich tu', 'cau tao tu', 'tach tu', 'nghia cua', 'dich cum tu', 'dich tu', 'dich', 'tra tu dien', 'tra cum tu',
  'tra tu', 'tra', 'noi', 'tu', 'cum tu'];
const suffixes = ['tieng bislama noi the nao', 'tieng viet noi the nao', 'tieng bislama noi sao', 'tieng viet noi sao',
  'sang tieng bislama', 'sang tieng viet', 'bang tieng bislama', 'bang tieng viet', 'sang bislama', 'bang bislama',
  'trong tieng bislama', 'trong tieng viet', 'tieng bislama la gi', 'tieng viet la gi',
  'co nghia la gi', 'nghia la gi', 'co nghia gi', 'in bislama', 'in vietnamese', 'la gi', 'mean'];
const neutralPrefixes = new Set(['what is', 'whats', 'tu', 'cum tu']);

export function dictionaryQuery(question: string) {
  const parts = question.trim().replace(/[?.!…]+$/u, '').trim().split(/\s+/);
  const tokens = parts.map((part) => foldText(part).replaceAll(' ', ''));
  const folded = tokens.join(' ');
  const opening = openings.find((item) => folded.startsWith(item + ' '));
  const offset = opening ? opening.split(' ').length : 0;
  const phrase = tokens.slice(offset).join(' ');
  const prefix = prefixes.find((item) => phrase.startsWith(item + ' '));
  const suffix = suffixes.find((item) => phrase.endsWith(' ' + item));
  const begin = offset + (prefix ? prefix.split(' ').length : 0);
  const end = parts.length - (suffix ? suffix.split(' ').length : 0);
  const term = parts.slice(begin, end).join(' ').replace(/^["“‘']+|["”’']+$/gu, '').trim();
  if (!term || term.length > 100 || end - begin > 8 || !foldText(term)) return null;
  const explicit = (prefix !== undefined && !neutralPrefixes.has(prefix)) || (suffix !== undefined && suffix !== 'la gi');
  return { term, explicit };
}

export function findCompoundMatch(term: string, locale: AppLocale): CompoundMatch | null {
  const folded = foldText(term);
  if (!folded) return null;
  const entry = compoundDeck.find((item) =>
    foldText(item.word) === folded || foldText(item.meaning.vi) === folded || foldText(item.meaning.en) === folded,
  );
  if (!entry) return null;
  return {
    word: entry.word,
    meaning: entry.meaning[locale],
    meaningVi: entry.meaning.vi,
    meaningEn: entry.meaning.en,
    parts: entry.parts.map((part) => ({ word: part.word, meaning: part.meaning[locale] })),
    explanation: entry.explanation[locale],
    source: entry.source,
    sourceUrl: `${APICS_SENTENCE_BASE}${entry.source}`,
  };
}

function collectVariants(concept: Concept, lang: 'bi' | 'vi', primaryText: string): string[] {
  const primaryNorm = primaryText.toLowerCase().normalize('NFC');
  const seen = new Set<string>([primaryNorm]);
  const variants: string[] = [];
  for (const expr of concept.expressions) {
    if (expr.lang !== lang) continue;
    const candidates = expr.is_primary ? expr.accepted_variants : [expr.text, ...expr.accepted_variants];
    for (const candidate of candidates) {
      const trimmed = candidate.trim();
      const normalized = trimmed.toLowerCase().normalize('NFC');
      if (!trimmed || seen.has(normalized)) continue;
      seen.add(normalized);
      variants.push(trimmed);
    }
  }
  return variants;
}

function firstAudioUrl(concept: Concept, lang: 'bi' | 'vi'): string | undefined {
  const primary = concept.expressions.find((item) => item.lang === lang && item.is_primary);
  if (primary?.audio[0]?.url) return primary.audio[0].url;
  return concept.expressions.find((item) => item.lang === lang && item.audio[0]?.url)?.audio[0]?.url;
}

function toLinkedPart(concept: Concept): LinkedConceptPart | null {
  const bi = concept.expressions.find((item) => item.lang === 'bi' && item.is_primary)?.text;
  const vi = concept.expressions.find((item) => item.lang === 'vi' && item.is_primary)?.text;
  if (!bi || !vi) return null;
  return {
    id: concept.concept_id,
    bi,
    vi,
    ...(concept.gloss_en ? { en: concept.gloss_en } : {}),
    ...(concept.pos ? { pos: concept.pos } : {}),
  };
}

function selectMatchedConcepts(concepts: Concept[], term: string): Concept[] {
  const exact = term.toLowerCase().normalize('NFC');
  const folded = foldText(term);
  const seen = new Set<string>();
  const pairs = concepts.flatMap((concept) => {
    const expressions = concept.expressions.flatMap(({ text, accepted_variants }) => [text, ...accepted_variants]);
    const exactMatch = expressions.some((text) => text.toLowerCase().normalize('NFC') === exact);
    if (!exactMatch && !expressions.some((text) => foldText(text) === folded)) return [];
    const bi = concept.expressions.find((item) => item.lang === 'bi' && item.is_primary)?.text;
    const vi = concept.expressions.find((item) => item.lang === 'vi' && item.is_primary)?.text;
    return bi && vi ? [{ concept, key: JSON.stringify([bi, vi]), exactMatch }] : [];
  });
  const hasExact = pairs.some(({ exactMatch }) => exactMatch);

  return pairs.flatMap(({ concept, key, exactMatch }) => {
    if ((hasExact && !exactMatch) || seen.has(key)) return [];
    seen.add(key);
    return [concept];
  }).slice(0, 4);
}

function toDictionaryMatch(concept: Concept, linkedById: ReadonlyMap<string, LinkedConceptPart>): DictionaryMatch | null {
  const bi = concept.expressions.find((item) => item.lang === 'bi' && item.is_primary)?.text;
  const vi = concept.expressions.find((item) => item.lang === 'vi' && item.is_primary)?.text;
  if (!bi || !vi) return null;

  const en = concept.gloss_en || undefined;
  const biVariants = collectVariants(concept, 'bi', bi);
  const viVariants = collectVariants(concept, 'vi', vi);
  const biAudioUrl = firstAudioUrl(concept, 'bi');
  const viAudioUrl = firstAudioUrl(concept, 'vi');
  const linkedParts = (concept.linked_concept_ids ?? []).flatMap((id) => {
    const resolved = linkedById.get(id);
    return resolved ? [resolved] : [];
  });

  return {
    id: concept.concept_id,
    bi,
    vi,
    ...(en ? { en } : {}),
    kind: concept.kind,
    ...(concept.pos ? { pos: concept.pos } : {}),
    ...(biVariants.length ? { biVariants } : {}),
    ...(viVariants.length ? { viVariants } : {}),
    ...(biAudioUrl ? { biAudioUrl } : {}),
    ...(viAudioUrl ? { viAudioUrl } : {}),
    ...(linkedParts.length ? { linkedParts } : {}),
  };
}

function buildLinkedMap(concepts: readonly Concept[], map = new Map<string, LinkedConceptPart>()) {
  for (const concept of concepts) {
    const part = toLinkedPart(concept);
    if (part) map.set(part.id, part);
  }
  return map;
}

export async function findDictionaryMatches(term: string): Promise<DictionaryMatch[]> {
  if (process.env.NEXT_PUBLIC_API_MOCK === 'true') {
    const { mockConcepts } = await import('@/mocks/data');
    const selected = selectMatchedConcepts(mockConcepts, term);
    const linkedById = buildLinkedMap(mockConcepts);
    return selected.flatMap((concept) => {
      const entry = toDictionaryMatch(concept, linkedById);
      return entry ? [entry] : [];
    });
  }

  const defaultContentUrl = process.env.NODE_ENV === 'development'
    ? developmentGateway() + '/api/content'
    : 'http://content:8082';
  const baseUrl = process.env.YUMI_RAG_CONTENT_URL?.trim() || defaultContentUrl;
  const client = createClient<paths>({ baseUrl });
  const result = await client.GET('/v1/dictionary', {
    params: { query: { q: term, limit: 12 } }, signal: AbortSignal.timeout(2_500), cache: 'no-store',
  });
  if (!result.response.ok || !result.data) throw new Error('Dictionary unavailable');

  const selected = selectMatchedConcepts(result.data.items, term);
  const linkedIds = new Set(selected.flatMap((concept) => concept.linked_concept_ids ?? []));
  // Dictionary results often include the words that make up a compound.
  const linkedById = buildLinkedMap(result.data.items.filter((item) => linkedIds.has(item.concept_id)));
  const missingLinkedIds = [...linkedIds].filter((id) => !linkedById.has(id));
  if (missingLinkedIds.length) {
    try {
      const linkedResult = await client.GET('/v1/concepts', {
        params: { query: { ids: missingLinkedIds } },
        querySerializer: { array: { style: 'form', explode: false } },
        signal: AbortSignal.timeout(2_500),
        cache: 'no-store',
      });
      if (linkedResult.response.ok && linkedResult.data) {
        buildLinkedMap(linkedResult.data.items, linkedById);
      }
    } catch {
      // We can still show the definition if the compound breakdown is unavailable.
    }
  }

  return selected.flatMap((concept) => {
    const entry = toDictionaryMatch(concept, linkedById);
    return entry ? [entry] : [];
  });
}
