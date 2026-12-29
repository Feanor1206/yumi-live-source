import type { components as Content } from '@/api/generated/content';
import { getStarterConcepts } from '@/features/content/samples';
import {
  defaultOrthographyVariants,
  normalize,
  type GradeLang,
  type OrthographyVariant,
} from '@/features/grading/grade';
import { compoundDeck } from '@/features/play/compound-deck';
import { primaryExpression } from '@/features/play/deck-utils';

type BundleConcept = Content['schemas']['BundleConcept'];

export type GlossSourceKind = 'concept' | 'compound' | 'compound_part';

export type GlossEntry = {
  id: string;
  bi: string;
  vi: string;
  en?: string;
  audioUrl?: string;
  source: GlossSourceKind;
  apicsRef?: string;
  variants?: readonly string[];
};

export type GlossIndex = {
  lang: GradeLang;
  entries: Map<string, GlossEntry>;
  maxWords: number;
  orthographyVariants: readonly OrthographyVariant[];
};

export type GlossSegment =
  | { kind: 'text'; text: string }
  | { kind: 'gloss'; text: string; entry: GlossEntry };

export type BuildGlossIndexOptions = {
  concepts?: readonly BundleConcept[];
  lang?: GradeLang;
  orthographyVariants?: readonly OrthographyVariant[];
};

const WORD_OR_SEP_PATTERN = /([\p{L}\p{N}]+)|([^\p{L}\p{N}]+)/gu;
const WORD_TEST_PATTERN = /^[\p{L}\p{N}]+$/u;
const PURE_SPACE_PATTERN = /^\s+$/;
const MAX_GLOSS_WORDS = 3;

function countWords(normalized: string): number {
  return normalized ? normalized.split(' ').filter(Boolean).length : 0;
}

function addEntryKey(
  entries: Map<string, GlossEntry>,
  rawKey: string,
  entry: GlossEntry,
  lang: GradeLang,
  orthographyVariants: readonly OrthographyVariant[],
  maxWordsRef: { value: number },
): void {
  const key = normalize(rawKey, lang, orthographyVariants);
  if (!key) return;
  const wordCount = countWords(key);
  if (wordCount === 0 || wordCount > MAX_GLOSS_WORDS) return;
  if (!entries.has(key)) {
    entries.set(key, entry);
    if (wordCount > maxWordsRef.value) maxWordsRef.value = wordCount;
  }
}

function indexConceptPool(
  concepts: readonly BundleConcept[],
  lang: GradeLang,
  orthographyVariants: readonly OrthographyVariant[],
  entries: Map<string, GlossEntry>,
  maxWordsRef: { value: number },
): void {
  for (const concept of concepts) {
    const biExpr = primaryExpression(concept, 'bi');
    const viExpr = primaryExpression(concept, 'vi');
    if (!biExpr?.text || !viExpr?.text) continue;

    const targetExpr = lang === 'bi' ? biExpr : viExpr;
    const normalizedPrimary = normalize(targetExpr.text, lang, orthographyVariants);
    const wordCount = countWords(normalizedPrimary);
    // Skip longer sentences so readers can tap individual words. Keep short ones like "mi oraet".
    if (concept.kind === 'sentence' && wordCount > 2) continue;
    if (wordCount === 0 || wordCount > MAX_GLOSS_WORDS) continue;

    // The popover and saved Recall card both label this recording with the Bislama headword.
    const audioUrl = biExpr.audio[0]?.url;
    const variants = (targetExpr.accepted_variants ?? []).filter((v) => v.trim().length > 0);
    const entry: GlossEntry = {
      id: concept.concept_id,
      bi: biExpr.text,
      vi: viExpr.text,
      ...(concept.gloss_en ? { en: concept.gloss_en } : {}),
      ...(audioUrl ? { audioUrl } : {}),
      source: 'concept',
      ...(variants.length ? { variants } : {}),
    };

    addEntryKey(entries, targetExpr.text, entry, lang, orthographyVariants, maxWordsRef);
    for (const variant of variants) {
      addEntryKey(entries, variant, entry, lang, orthographyVariants, maxWordsRef);
    }
    for (const expr of concept.expressions) {
      if (expr.lang !== lang || expr.expression_id === targetExpr.expression_id) continue;
      addEntryKey(entries, expr.text, entry, lang, orthographyVariants, maxWordsRef);
      for (const variant of expr.accepted_variants ?? []) {
        addEntryKey(entries, variant, entry, lang, orthographyVariants, maxWordsRef);
      }
    }
  }
}

export function buildGlossIndex(options: BuildGlossIndexOptions = {}): GlossIndex {
  const lang: GradeLang = options.lang ?? 'bi';
  const orthographyVariants = options.orthographyVariants ?? defaultOrthographyVariants;
  const entries = new Map<string, GlossEntry>();
  const maxWordsRef = { value: 1 };

  // Prefer published entries because they carry the real IDs and approved recordings.
  if (options.concepts?.length) {
    indexConceptPool(options.concepts, lang, orthographyVariants, entries, maxWordsRef);
  }

  // Fill gaps with the starter words bundled with Yumi.
  indexConceptPool(getStarterConcepts(), lang, orthographyVariants, entries, maxWordsRef);

  // APiCS compounds and their parts (Meyerhoff / Tabi, CC BY 4.0).
  if (lang === 'bi') {
    for (const compound of compoundDeck) {
      const compoundEntry: GlossEntry = {
        id: `apics:${compound.source}`,
        bi: compound.word,
        vi: compound.meaning.vi,
        en: compound.meaning.en,
        source: 'compound',
        apicsRef: compound.source,
      };
      addEntryKey(entries, compound.word, compoundEntry, 'bi', orthographyVariants, maxWordsRef);
    }

    for (const compound of compoundDeck) {
      for (const part of compound.parts) {
        const normPart = normalize(part.word, 'bi', orthographyVariants);
        if (!normPart) continue;
        const partEntry: GlossEntry = {
          id: `apics-part:${normPart}`,
          bi: part.word,
          vi: part.meaning.vi,
          en: part.meaning.en,
          source: 'compound_part',
          apicsRef: compound.source,
        };
        addEntryKey(entries, part.word, partEntry, 'bi', orthographyVariants, maxWordsRef);
      }
    }
  }

  return {
    lang,
    entries,
    maxWords: maxWordsRef.value,
    orthographyVariants,
  };
}

export function lookupGloss(term: string, index: GlossIndex): GlossEntry | null {
  const key = normalize(term, index.lang, index.orthographyVariants);
  if (!key) return null;
  return index.entries.get(key) ?? null;
}

export function segmentGlossableText(text: string, index: GlossIndex): GlossSegment[] {
  if (!text) return [];
  const rawTokens = text.match(WORD_OR_SEP_PATTERN);
  if (!rawTokens) return [{ kind: 'text', text }];

  const segments: GlossSegment[] = [];
  const pushText = (chunk: string) => {
    const prev = segments.at(-1);
    if (prev && prev.kind === 'text') prev.text += chunk;
    else segments.push({ kind: 'text', text: chunk });
  };

  let cursor = 0;
  while (cursor < rawTokens.length) {
    const token = rawTokens[cursor] ?? '';
    if (!WORD_TEST_PATTERN.test(token)) {
      pushText(token);
      cursor += 1;
      continue;
    }

    let matchedSpanLength = 0;
    let matchedEntry: GlossEntry | null = null;
    let matchedText = '';

    // Try the longest phrase first. Punctuation ends a phrase.
    for (let words = Math.min(index.maxWords, MAX_GLOSS_WORDS); words >= 1; words -= 1) {
      const endIndex = cursor + (words - 1) * 2;
      if (endIndex >= rawTokens.length) continue;

      let validSpan = true;
      let candidate = '';
      for (let offset = cursor; offset <= endIndex; offset += 1) {
        const piece = rawTokens[offset] ?? '';
        const isWordSlot = (offset - cursor) % 2 === 0;
        if (isWordSlot && !WORD_TEST_PATTERN.test(piece)) {
          validSpan = false;
          break;
        }
        if (!isWordSlot && !PURE_SPACE_PATTERN.test(piece)) {
          validSpan = false;
          break;
        }
        candidate += piece;
      }

      if (!validSpan) continue;
      const found = lookupGloss(candidate, index);
      if (found) {
        matchedSpanLength = endIndex - cursor + 1;
        matchedEntry = found;
        matchedText = candidate;
        break;
      }
    }

    if (matchedEntry && matchedSpanLength > 0) {
      segments.push({ kind: 'gloss', text: matchedText, entry: matchedEntry });
      cursor += matchedSpanLength;
    } else {
      pushText(token);
      cursor += 1;
    }
  }

  return segments;
}
