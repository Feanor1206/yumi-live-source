import type { components as Content } from '@/api/generated/content';
import { getStarterConcepts } from '@/features/content/samples';
import { collectAcceptedAnswers, normalize, type GradeLang } from '@/features/grading/grade';
import type { AppLocale } from '@/i18n/routing';
import { compoundDeck } from './compound-deck';
import {
  APICS_LICENSE_URL,
  APICS_SENTENCE_BASE,
  deterministicOrder,
  primaryExpression,
} from './deck-utils';
import { callReplies } from './scripted-call';
import { shuffle } from './shuffle';
import { hotelClips, peaceCorpsAudio, peaceCorpsScript } from './voice-clips';

type BundleConcept = Content['schemas']['BundleConcept'];

export type ClozeCorpusKind = 'published' | 'peace_corps' | 'apics';

export type ClozeAttribution = {
  kind: ClozeCorpusKind;
  label: string;
  license: string;
  sourceUrl?: string;
  audioSourceUrl?: string;
  licenseUrl?: string;
};

export type ClozeItem = {
  id: string;
  lang: GradeLang;
  before: string;
  after: string;
  answer: string;
  accepted: string[];
  fullSentence: string;
  cue: string;
  cueVi: string;
  cueEn?: string;
  partGloss?: string;
  explanation?: string;
  audioUrl?: string;
  domainTag: string;
  choices: string[];
  attribution: ClozeAttribution;
};

export type BuildClozeDeckOptions = {
  concepts?: readonly BundleConcept[];
  locale?: AppLocale;
  limit?: number;
  shuffleFn?: <T>(entries: readonly T[]) => T[];
};

type RawClozeSeed = Omit<ClozeItem, 'choices'>;

// Each missing word comes from a Peace Corps Vanuatu Lesson 9 sentence.
const peaceCorpsClipTargets: ReadonlyArray<{
  key: keyof typeof hotelClips;
  token: string;
  domainTag: string;
}> = [
  { key: 'greeting', token: 'helpem', domainTag: 'hotel:service' },
  { key: 'price', token: 'naet', domainTag: 'hotel:rate' },
  { key: 'perPerson', token: 'namba', domainTag: 'hotel:rate' },
  { key: 'stay', token: 'hamas', domainTag: 'hotel:stay' },
  { key: 'confirmed', token: 'buking', domainTag: 'hotel:booking' },
  { key: 'goodbye', token: 'welkam', domainTag: 'hotel:farewell' },
];

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function splitSentenceOnToken(sentence: string, token: string): { before: string; matched: string; after: string } | null {
  const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])(${escapeRegExp(token)})(?=$|[^\\p{L}\\p{N}])`, 'iu');
  const match = pattern.exec(sentence);
  if (!match || match.index === undefined) return null;
  const prefix = match[1] ?? '';
  const matched = match[2];
  if (!matched) return null;
  const start = match.index + prefix.length;
  return {
    before: sentence.slice(0, start),
    matched,
    after: sentence.slice(start + matched.length),
  };
}

function pickContentToken(sentence: string): string | null {
  const tokens = sentence.match(/[\p{L}\p{N}]+/gu) ?? [];
  if (tokens.length < 2) return null;
  const candidates = tokens.filter((token, idx) => {
    if (token.length < 4) return false;
    // Skip capitalized mid-sentence proper names (e.g., "Hoang").
    if (idx > 0 && token[0] === token[0].toUpperCase() && token[0] !== token[0].toLowerCase()) return false;
    return true;
  });
  return candidates.sort((a, b) => b.length - a.length)[0] ?? null;
}

function buildPublishedSeeds(
  concepts: readonly BundleConcept[],
  locale: AppLocale,
): { linkedSeeds: RawClozeSeed[]; otherSeeds: RawClozeSeed[] } {
  const byId = new Map<string, BundleConcept>();
  const wordConcepts: BundleConcept[] = [];

  for (const concept of concepts) {
    byId.set(concept.concept_id, concept);
    if (concept.kind === 'word') wordConcepts.push(concept);
  }

  const linkedSeeds: RawClozeSeed[] = [];
  const otherSeeds: RawClozeSeed[] = [];

  for (const concept of concepts) {
    if (concept.kind !== 'sentence' && concept.kind !== 'phrase') continue;
    const biExpr = primaryExpression(concept, 'bi');
    const viExpr = primaryExpression(concept, 'vi');
    if (!biExpr?.text || !viExpr?.text) continue;

    let targetToken: string | null = null;
    let accepted: string[] = [];
    let partGloss: string | undefined;
    let isLinkedTarget = false;

    for (const linkedId of concept.linked_concept_ids ?? []) {
      const linked = byId.get(linkedId);
      if (!linked) continue;
      const linkedBi = primaryExpression(linked, 'bi')?.text;
      if (!linkedBi || linkedBi.includes(' ')) continue;
      if (splitSentenceOnToken(biExpr.text, linkedBi)) {
        targetToken = linkedBi;
        accepted = collectAcceptedAnswers(linked, 'bi');
        const linkedVi = primaryExpression(linked, 'vi')?.text;
        partGloss = locale === 'en' && linked.gloss_en ? linked.gloss_en : linkedVi;
        isLinkedTarget = true;
        break;
      }
    }

    if (!targetToken) {
      for (const wordConcept of wordConcepts) {
        const wordBi = primaryExpression(wordConcept, 'bi')?.text;
        if (!wordBi || wordBi.includes(' ')) continue;
        if (splitSentenceOnToken(biExpr.text, wordBi)) {
          targetToken = wordBi;
          accepted = collectAcceptedAnswers(wordConcept, 'bi');
          const wordVi = primaryExpression(wordConcept, 'vi')?.text;
          partGloss = locale === 'en' && wordConcept.gloss_en ? wordConcept.gloss_en : wordVi;
          break;
        }
      }
    }

    if (!targetToken) {
      targetToken = pickContentToken(biExpr.text);
      if (targetToken) accepted = [targetToken];
    }

    if (!targetToken) continue;
    const split = splitSentenceOnToken(biExpr.text, targetToken);
    if (!split) continue;

    const variantTokens = new Set<string>([split.matched, ...accepted]);
    for (const variant of biExpr.accepted_variants ?? []) {
      if (
        variant.toLowerCase().startsWith(split.before.toLowerCase())
        && variant.toLowerCase().endsWith(split.after.toLowerCase())
      ) {
        const middle = variant.slice(split.before.length, variant.length - split.after.length).trim();
        if (middle && !middle.includes(' ')) variantTokens.add(middle);
      }
    }

    const cue = locale === 'en' && concept.gloss_en ? concept.gloss_en : viExpr.text;
    const seed: RawClozeSeed = {
      id: `published:${concept.concept_id}`,
      lang: 'bi',
      before: split.before,
      after: split.after,
      answer: split.matched,
      accepted: [...variantTokens],
      fullSentence: biExpr.text,
      cue,
      cueVi: viExpr.text,
      ...(concept.gloss_en ? { cueEn: concept.gloss_en } : {}),
      ...(partGloss ? { partGloss } : {}),
      ...(biExpr.audio[0]?.url ? { audioUrl: biExpr.audio[0].url } : {}),
      domainTag: `published:${concept.kind}:l${concept.level}`,
      attribution: { kind: 'published', label: 'Yumi Curriculum', license: 'Published curriculum' },
    };
    if (isLinkedTarget) linkedSeeds.push(seed);
    else otherSeeds.push(seed);
  }

  return { linkedSeeds, otherSeeds };
}

function buildPeaceCorpsSeeds(locale: AppLocale): RawClozeSeed[] {
  const seeds: RawClozeSeed[] = [];
  const attribution: ClozeAttribution = {
    kind: 'peace_corps',
    label: 'Peace Corps Vanuatu (2010), Lesson 9',
    license: 'Public Domain',
    sourceUrl: peaceCorpsScript,
    audioSourceUrl: peaceCorpsAudio,
  };

  for (const entry of peaceCorpsClipTargets) {
    const clip = hotelClips[entry.key];
    const split = splitSentenceOnToken(clip.text, entry.token);
    if (!split) continue;
    seeds.push({
      id: `peace-corps:clip:${clip.id}`,
      lang: 'bi',
      before: split.before,
      after: split.after,
      answer: split.matched,
      accepted: [split.matched],
      fullSentence: clip.text,
      cue: clip.meaning[locale],
      cueVi: clip.meaning.vi,
      cueEn: clip.meaning.en,
      audioUrl: clip.url,
      domainTag: entry.domainTag,
      attribution,
    });
  }

  const greetingReply = callReplies.greeting[0];
  if (greetingReply) {
    const split = splitSentenceOnToken(greetingReply.text, 'empti');
    if (split) {
      seeds.push({
        id: 'peace-corps:reply:empti',
        lang: 'bi',
        before: split.before,
        after: split.after,
        answer: split.matched,
        accepted: [split.matched],
        fullSentence: greetingReply.text,
        cue: greetingReply.meaning[locale],
        cueVi: greetingReply.meaning.vi,
        cueEn: greetingReply.meaning.en,
        domainTag: 'hotel:inquiry',
        attribution,
      });
    }
  }

  return seeds;
}

function buildApicsSeeds(locale: AppLocale): RawClozeSeed[] {
  const seeds: RawClozeSeed[] = [];

  for (const entry of compoundDeck) {
    if (!entry.word.includes(' ')) continue;
    const lastPart = entry.parts.at(-1);
    if (!lastPart) continue;
    const split = splitSentenceOnToken(entry.word, lastPart.word);
    if (!split) continue;

    seeds.push({
      id: `apics:${entry.source}`,
      lang: 'bi',
      before: split.before,
      after: split.after,
      answer: split.matched,
      accepted: [split.matched],
      fullSentence: entry.word,
      cue: entry.meaning[locale],
      cueVi: entry.meaning.vi,
      cueEn: entry.meaning.en,
      partGloss: lastPart.meaning[locale],
      explanation: entry.explanation[locale],
      domainTag: `apics:${entry.source}`,
      attribution: {
        kind: 'apics',
        label: `APiCS Bislama ${entry.source}`,
        license: 'CC BY 4.0',
        sourceUrl: `${APICS_SENTENCE_BASE}${entry.source}`,
        licenseUrl: APICS_LICENSE_URL,
      },
    });
  }

  return seeds;
}

function interleaveSeeds(seeds: readonly RawClozeSeed[]): RawClozeSeed[] {
  const buckets: RawClozeSeed[][] = [
    seeds.filter((item) => item.attribution.kind === 'published'),
    seeds.filter((item) => item.attribution.kind === 'peace_corps'),
    seeds.filter((item) => item.attribution.kind === 'apics'),
  ];
  const ordered: RawClozeSeed[] = [];

  while (buckets.some((bucket) => bucket.length > 0)) {
    for (const bucket of buckets) {
      if (!bucket.length) continue;
      const previousDomain = ordered.at(-1)?.domainTag;
      let pickIndex = bucket.findIndex((item) => item.domainTag !== previousDomain);
      if (pickIndex === -1) pickIndex = 0;
      const [picked] = bucket.splice(pickIndex, 1);
      if (picked) ordered.push(picked);
    }
  }

  return ordered;
}

function buildChoices(
  seed: RawClozeSeed,
  allSeeds: readonly RawClozeSeed[],
  extraVerifiedWords: readonly { word: string; domainTag: string }[],
): string[] {
  const blocked = new Set<string>([
    normalize(seed.answer, seed.lang),
    ...seed.accepted.map((item) => normalize(item, seed.lang)),
  ]);
  const seen = new Set<string>();
  const crossDomain: string[] = [];
  const sameDomain: string[] = [];

  const consider = (word: string, domainTag: string) => {
    const trimmed = word.trim();
    const norm = normalize(trimmed, seed.lang);
    if (!trimmed || !norm || trimmed.includes(' ') || blocked.has(norm) || seen.has(norm)) return;
    seen.add(norm);
    if (domainTag !== seed.domainTag) crossDomain.push(trimmed);
    else sameDomain.push(trimmed);
  };

  for (const other of allSeeds) {
    if (other.id === seed.id || other.lang !== seed.lang) continue;
    consider(other.answer, other.domainTag);
  }
  for (const extra of extraVerifiedWords) {
    consider(extra.word, extra.domainTag);
  }

  const distractors = [
    ...deterministicOrder(crossDomain, `${seed.id}:cross`),
    ...deterministicOrder(sameDomain, `${seed.id}:same`),
  ].slice(0, 3);

  return deterministicOrder([seed.answer, ...distractors], `${seed.id}:choices`);
}

export function buildClozeDeck(options: BuildClozeDeckOptions = {}): ClozeItem[] {
  const locale: AppLocale = options.locale ?? 'vi';
  const limit = Math.max(1, options.limit ?? 8);
  const shuffleFn = options.shuffleFn ?? shuffle;

  const starterConcepts = getStarterConcepts();
  const conceptPool = [...(options.concepts ?? []), ...starterConcepts];
  const dedupedConcepts: BundleConcept[] = [];
  const seenConceptIds = new Set<string>();
  for (const concept of conceptPool) {
    if (seenConceptIds.has(concept.concept_id)) continue;
    seenConceptIds.add(concept.concept_id);
    dedupedConcepts.push(concept);
  }

  const { linkedSeeds, otherSeeds } = buildPublishedSeeds(dedupedConcepts, locale);
  const publishedSeeds = [...shuffleFn(linkedSeeds), ...shuffleFn(otherSeeds)];
  const peaceCorpsSeeds = shuffleFn(buildPeaceCorpsSeeds(locale));
  const apicsSeeds = shuffleFn(buildApicsSeeds(locale));

  const uniqueSeeds: RawClozeSeed[] = [];
  const seenSentenceKeys = new Set<string>();
  for (const seed of [...publishedSeeds, ...peaceCorpsSeeds, ...apicsSeeds]) {
    const key = normalize(seed.fullSentence, seed.lang);
    if (seenSentenceKeys.has(key)) continue;
    seenSentenceKeys.add(key);
    uniqueSeeds.push(seed);
  }

  const interleaved = interleaveSeeds(uniqueSeeds).slice(0, limit);

  const extraVerifiedWords: { word: string; domainTag: string }[] = [];
  for (const concept of dedupedConcepts) {
    if (concept.kind !== 'word') continue;
    const bi = primaryExpression(concept, 'bi')?.text;
    if (bi && !bi.includes(' ')) {
      extraVerifiedWords.push({ word: bi, domainTag: `published:word:l${concept.level}` });
    }
  }
  for (const entry of compoundDeck) {
    for (const part of entry.parts) {
      if (!part.word.includes(' ')) {
        extraVerifiedWords.push({ word: part.word, domainTag: `apics:${entry.source}` });
      }
    }
  }

  return interleaved.map((seed) => ({
    ...seed,
    choices: buildChoices(seed, uniqueSeeds, extraVerifiedWords),
  }));
}
