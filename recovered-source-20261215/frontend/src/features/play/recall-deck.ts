import type { components as Content } from '@/api/generated/content';
import { getStarterConcepts } from '@/features/content/samples';
import { collectAcceptedAnswers, normalize, type GradeLang } from '@/features/grading/grade';
import {
  classifyWordMastery,
  rankWordsForRecall,
  type RecallPriority,
  type WordStrength,
} from '@/features/study/mastery';
import type { SavedWordEntry } from '@/features/study/mnemonics';
import type { AppLocale } from '@/i18n/routing';
import { compoundDeck } from './compound-deck';
import { APICS_SENTENCE_BASE, deterministicOrder, maskInitials, primaryExpression } from './deck-utils';
import { shuffle } from './shuffle';

type BundleConcept = Content['schemas']['BundleConcept'];

export type RecallDirection = 'productive' | 'receptive' | 'mixed';
export type RecallSource = 'weak' | 'gap' | 'leeches' | 'saved' | 'starter' | 'compounds';

export type RecallCard = {
  cardId: string;
  conceptId: string;
  prompt: string;
  promptLang: 'bi' | 'vi' | 'en';
  promptGlossEn?: string;
  answer: string;
  answerLang: GradeLang;
  accepted: string[];
  direction: 'productive' | 'receptive';
  audioUrl?: string;
  answerAudioUrl?: string;
  domainTag: string;
  hasProductiveGap?: boolean;
  isLeech?: boolean;
  sourceLabel?: string;
  sourceUrl?: string;
  requeueCount: number;
  isBreakthroughRetry: boolean;
  distractors: string[];
};

export type RecallDeckResult = {
  cards: RecallCard[];
  resolvedSource: RecallSource;
  usesApicsAttribution: boolean;
};

export type BuildRecallDeckOptions = {
  source?: RecallSource;
  direction?: RecallDirection;
  roundSize?: number;
  learnerLang?: GradeLang;
  targetLang?: GradeLang;
  locale?: AppLocale;
  weakestWords?: readonly WordStrength[];
  concepts?: readonly BundleConcept[];
  savedWords?: readonly SavedWordEntry[];
  filterConceptIds?: readonly string[];
  now?: number;
  shuffleFn?: <T>(entries: readonly T[]) => T[];
};

type CandidateEntry = {
  conceptId: string;
  bi: string;
  vi: string;
  glossEn?: string;
  biAccepted: string[];
  viAccepted: string[];
  biAudioUrl?: string;
  viAudioUrl?: string;
  domainTag: string;
  hasProductiveGap?: boolean;
  isLeech?: boolean;
  sourceLabel?: string;
  sourceUrl?: string;
  isApics?: boolean;
};

const vowelPattern = /[aeiouyàáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹ]/iu;

export function buildRecallSkeleton(answer: string): string {
  return maskInitials(answer);
}

export function buildRecallVowelPattern(answer: string): string {
  return answer
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const chars = Array.from(word);
      return chars
        .map((char, index) => {
          if (index === 0 || index === chars.length - 1) return char;
          if (!/[\p{L}\p{N}]/u.test(char)) return char;
          return vowelPattern.test(char) ? char : '_';
        })
        .join(' ');
    })
    .join('   ');
}

function conceptDomain(concept: BundleConcept): string {
  const pos = concept.pos?.trim();
  return pos ? `${concept.kind}:${pos}` : `${concept.kind}:l${concept.level}`;
}

function conceptToCandidate(
  concept: BundleConcept,
  mastery?: { hasProductiveGap: boolean; isLeech: boolean },
): CandidateEntry | null {
  const biExpr = primaryExpression(concept, 'bi');
  const viExpr = primaryExpression(concept, 'vi');
  if (!biExpr?.text || !viExpr?.text) return null;

  const biAccepted = collectAcceptedAnswers(concept, 'bi');
  const viAccepted = collectAcceptedAnswers(concept, 'vi');

  return {
    conceptId: concept.concept_id,
    bi: biExpr.text,
    vi: viExpr.text,
    ...(concept.gloss_en ? { glossEn: concept.gloss_en } : {}),
    biAccepted: biAccepted.length ? biAccepted : [biExpr.text],
    viAccepted: viAccepted.length ? viAccepted : [viExpr.text],
    ...(biExpr.audio[0]?.url ? { biAudioUrl: biExpr.audio[0].url } : {}),
    ...(viExpr.audio[0]?.url ? { viAudioUrl: viExpr.audio[0].url } : {}),
    domainTag: conceptDomain(concept),
    ...(mastery ? { hasProductiveGap: mastery.hasProductiveGap, isLeech: mastery.isLeech } : {}),
  };
}

function savedWordToCandidate(entry: SavedWordEntry): CandidateEntry {
  return {
    conceptId: entry.conceptId,
    bi: entry.bi,
    vi: entry.vi,
    ...(entry.glossEn ? { glossEn: entry.glossEn } : {}),
    biAccepted: [entry.bi],
    viAccepted: [entry.vi],
    ...(entry.audioUrl ? { biAudioUrl: entry.audioUrl } : {}),
    domainTag: 'saved',
  };
}

function compoundToCandidate(entry: (typeof compoundDeck)[number]): CandidateEntry {
  return {
    conceptId: `apics:${entry.source}`,
    bi: entry.word,
    vi: entry.meaning.vi,
    glossEn: entry.meaning.en,
    biAccepted: [entry.word],
    viAccepted: [entry.meaning.vi],
    domainTag: 'compound',
    sourceLabel: `APiCS ${entry.source}`,
    sourceUrl: `${APICS_SENTENCE_BASE}${entry.source}`,
    isApics: true,
  };
}

// Separate similar words when the deck allows it.
function interleaveByDomain(entries: readonly CandidateEntry[]): CandidateEntry[] {
  const remaining = [...entries];
  const ordered: CandidateEntry[] = [];

  while (remaining.length) {
    const previousDomain = ordered.at(-1)?.domainTag;
    let pickIndex = remaining.findIndex((item) => item.domainTag !== previousDomain);
    if (pickIndex === -1) pickIndex = 0;
    const [picked] = remaining.splice(pickIndex, 1);
    if (picked) ordered.push(picked);
  }

  return ordered;
}

function pickDistractors(
  entry: CandidateEntry,
  answerLang: GradeLang,
  allEntries: readonly CandidateEntry[],
): string[] {
  const accepted = answerLang === 'bi' ? entry.biAccepted : entry.viAccepted;
  const blocked = new Set(accepted.map((item) => normalize(item, answerLang)));
  const seen = new Set<string>();
  const crossDomain: string[] = [];
  const sameDomain: string[] = [];

  for (const other of allEntries) {
    if (other.conceptId === entry.conceptId) continue;
    const text = answerLang === 'bi' ? other.bi : other.vi;
    const norm = normalize(text, answerLang);
    if (!text || !norm || blocked.has(norm) || seen.has(norm)) continue;
    seen.add(norm);
    if (other.domainTag !== entry.domainTag) crossDomain.push(text);
    else sameDomain.push(text);
  }

  return [
    ...deterministicOrder(crossDomain, `${entry.conceptId}:${answerLang}:cross`),
    ...deterministicOrder(sameDomain, `${entry.conceptId}:${answerLang}:same`),
  ].slice(0, 3);
}

export function buildRecallDeck(options: BuildRecallDeckOptions = {}): RecallDeckResult {
  const direction: RecallDirection = options.direction ?? 'productive';
  const roundSize = Math.max(1, options.roundSize ?? 6);
  const learnerLang: GradeLang = options.learnerLang ?? 'vi';
  const targetLang: GradeLang = options.targetLang ?? (learnerLang === 'vi' ? 'bi' : 'vi');
  const locale: AppLocale = options.locale ?? 'vi';
  const now = options.now ?? Date.now();
  const shuffleFn = options.shuffleFn ?? shuffle;

  const starterConcepts = getStarterConcepts();
  const userConcepts = options.concepts ?? [];
  const conceptMap = new Map<string, BundleConcept>();
  for (const concept of [...userConcepts, ...starterConcepts]) {
    if (!conceptMap.has(concept.concept_id)) {
      conceptMap.set(concept.concept_id, concept);
    }
  }

  const weakestWords = options.weakestWords ?? [];
  const savedWords = options.savedWords ?? [];
  const priority: RecallPriority = options.source === 'gap'
    ? 'gap'
    : options.source === 'leeches'
      ? 'leech'
      : 'default';

  const rankedLearned = rankWordsForRecall(weakestWords, priority, now);
  const learnedCandidates: CandidateEntry[] = [];
  for (const word of rankedLearned) {
    const concept = conceptMap.get(word.concept_id);
    if (!concept) continue;
    const mastery = classifyWordMastery(word, now);
    if (options.source === 'gap' && !mastery.hasProductiveGap) continue;
    if (options.source === 'leeches' && !mastery.isLeech) continue;
    const candidate = conceptToCandidate(concept, mastery);
    if (candidate) learnedCandidates.push(candidate);
  }

  const savedCandidates = savedWords.map(savedWordToCandidate);
  const starterCandidates = shuffleFn(starterConcepts).flatMap((concept) => {
    const candidate = conceptToCandidate(concept);
    return candidate ? [candidate] : [];
  });
  const apicsCandidates = shuffleFn(compoundDeck).map(compoundToCandidate);

  let resolvedSource: RecallSource = options.source ?? 'starter';
  const primaryPool: CandidateEntry[] = [];

  if (options.source === 'compounds') {
    resolvedSource = 'compounds';
    primaryPool.push(...apicsCandidates);
  } else if (options.source === 'saved') {
    resolvedSource = 'saved';
    primaryPool.push(...savedCandidates);
  } else if ((options.source === 'gap' || options.source === 'leeches' || options.source === 'weak') && learnedCandidates.length) {
    resolvedSource = options.source;
    primaryPool.push(...learnedCandidates);
  } else if (!options.source && learnedCandidates.length >= 4) {
    resolvedSource = 'weak';
    primaryPool.push(...learnedCandidates);
  } else if (!options.source && savedCandidates.length >= 4) {
    resolvedSource = 'saved';
    primaryPool.push(...savedCandidates);
  } else {
    resolvedSource = 'starter';
    primaryPool.push(...learnedCandidates, ...savedCandidates, ...starterCandidates);
  }

  const filterSet = options.filterConceptIds?.length ? new Set(options.filterConceptIds) : null;
  const maxItems = filterSet ? Math.max(roundSize, filterSet.size) : roundSize;
  const deduped: CandidateEntry[] = [];
  const seenIds = new Set<string>();
  const seenBi = new Set<string>();

  const addCandidate = (candidate: CandidateEntry) => {
    if (deduped.length >= maxItems) return;
    if (filterSet && !filterSet.has(candidate.conceptId)) return;
    const biKey = normalize(candidate.bi, 'bi');
    if (seenIds.has(candidate.conceptId) || seenBi.has(biKey)) return;
    seenIds.add(candidate.conceptId);
    seenBi.add(biKey);
    deduped.push(candidate);
  };

  if (options.source === 'saved') {
    // If the learner chose a notebook, keep that choice even when it is empty.
    // Published words still provide distractors, not additional scored cards.
    for (const item of primaryPool) addCandidate(item);
  } else if (filterSet) {
    // A retry can include a starter word or an APiCS card from the previous round.
    for (const item of [...primaryPool, ...learnedCandidates, ...savedCandidates, ...starterCandidates, ...apicsCandidates]) {
      addCandidate(item);
    }
  } else {
    for (const item of primaryPool) addCandidate(item);
    if (deduped.length < roundSize) {
      for (const item of starterCandidates) addCandidate(item);
      for (const item of apicsCandidates) addCandidate(item);
    }
  }

  const interleaved = interleaveByDomain(deduped);
  const distractorUniverse: CandidateEntry[] = [
    ...interleaved,
    ...starterCandidates,
    ...apicsCandidates,
  ];

  const cards: RecallCard[] = interleaved.map((entry, idx) => {
    const cardDirection: 'productive' | 'receptive' = direction === 'mixed'
      ? (idx % 2 === 0 ? 'productive' : 'receptive')
      : direction;

    const promptLang: 'bi' | 'vi' | 'en' = cardDirection === 'productive'
      ? (locale === 'en' && entry.isApics && entry.glossEn ? 'en' : learnerLang)
      : targetLang;
    const answerLang: GradeLang = cardDirection === 'productive' ? targetLang : learnerLang;

    const prompt = promptLang === 'bi'
      ? entry.bi
      : promptLang === 'en' && entry.glossEn
        ? entry.glossEn
        : entry.vi;
    const answer = answerLang === 'bi' ? entry.bi : entry.vi;
    const accepted = answerLang === 'bi' ? entry.biAccepted : entry.viAccepted;
    const audioUrl = promptLang === 'bi' ? entry.biAudioUrl : promptLang === 'vi' ? entry.viAudioUrl : undefined;
    const answerAudioUrl = answerLang === 'bi' ? entry.biAudioUrl : entry.viAudioUrl;

    return {
      cardId: `${entry.conceptId}:0`,
      conceptId: entry.conceptId,
      prompt,
      promptLang,
      ...(entry.glossEn ? { promptGlossEn: entry.glossEn } : {}),
      answer,
      answerLang,
      accepted,
      direction: cardDirection,
      ...(audioUrl ? { audioUrl } : {}),
      ...(answerAudioUrl ? { answerAudioUrl } : {}),
      domainTag: entry.domainTag,
      ...(entry.hasProductiveGap ? { hasProductiveGap: true } : {}),
      ...(entry.isLeech ? { isLeech: true } : {}),
      ...(entry.sourceLabel ? { sourceLabel: entry.sourceLabel } : {}),
      ...(entry.sourceUrl ? { sourceUrl: entry.sourceUrl } : {}),
      requeueCount: 0,
      isBreakthroughRetry: false,
      distractors: pickDistractors(entry, answerLang, distractorUniverse),
    };
  });

  return {
    cards,
    resolvedSource,
    usesApicsAttribution: interleaved.some((entry) => Boolean(entry.isApics)),
  };
}
