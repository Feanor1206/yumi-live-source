import type { components as Content } from '@/api/generated/content';
import { getStarterConcepts } from '@/features/content/samples';
import { collectAcceptedAnswers, gradeAnswer, normalize, type GradeResult } from '@/features/grading/grade';
import type { AppLocale } from '@/i18n/routing';
import { compoundDeck } from './compound-deck';
import { APICS_LICENSE_URL, APICS_SENTENCE_BASE, primaryExpression } from './deck-utils';
import { callReplies, type CallStep } from './scripted-call';
import { shuffle } from './shuffle';
import { hotelClips, peaceCorpsAudio, peaceCorpsScript } from './voice-clips';

type BundleConcept = Content['schemas']['BundleConcept'];

export type BuilderCorpusKind = 'published' | 'peace_corps' | 'apics';

export type BuilderGrammarTag =
  | 'blong'
  | 'long'
  | 'bae'
  | 'predicate-i'
  | 'stap-em'
  | 'tumas'
  | 'compounds'
  | 'svo';

export type BuilderAttribution = {
  kind: BuilderCorpusKind;
  label: string;
  license: string;
  sourceUrl?: string;
  audioSourceUrl?: string;
  licenseUrl?: string;
};

export type BuilderTile = {
  id: string;
  text: string;
};

export type BuilderItem = {
  id: string;
  conceptId?: string;
  lang: 'bi';
  fullSentence: string;
  accepted: string[];
  tokens: string[];
  tiles: BuilderTile[];
  cue: string;
  cueVi: string;
  cueEn?: string;
  audioUrl?: string;
  grammarTag: BuilderGrammarTag;
  grammarHint: Record<AppLocale, string>;
  attribution: BuilderAttribution;
};

export type BuildBuilderDeckOptions = {
  concepts?: readonly BundleConcept[];
  locale?: AppLocale;
  limit?: number;
  shuffleFn?: <T>(entries: readonly T[]) => T[];
};

export type BuilderEvaluation = {
  itemId: string;
  submitted: string;
  selectedTileIds: string[];
  grade: GradeResult;
  passed: boolean;
  isWordOrderSwap: boolean;
};

export type BuilderRound = {
  items: BuilderItem[];
  index: number;
  selectedTileIds: string[];
  lastEvaluation: BuilderEvaluation | null;
  evaluations: BuilderEvaluation[];
  completed: boolean;
};

export type BuilderSummary = {
  total: number;
  correct: number;
  wordOrderSwaps: number;
  accuracy: number;
  attributions: BuilderAttribution[];
};

// Keep these names capitalized when shuffling the tiles.
const PROPER_NOUNS = new Set(['Hoang', 'Kokonat', 'Pams']);
const EDGE_PUNCTUATION = /^[.,!?;:"()\u2026\u2013\u2014-]+|[.,!?;:"()\u2026\u2013\u2014-]+$/g;

const GRAMMAR_HINTS: Record<BuilderGrammarTag, Record<AppLocale, string>> = {
  blong: {
    vi: 'Trợ từ “blong” nối sở hữu/thuộc về theo thứ tự: vật sở hữu + blong + chủ sở hữu (vd. nem blong mi).',
    en: 'The connector “blong” links possession/relation in order: head noun + blong + owner (e.g. nem blong mi).',
  },
  bae: {
    vi: 'Trợ từ tương lai “bae” thường đứng đầu mệnh đề trước chủ ngữ: bae + chủ ngữ + động từ.',
    en: 'Future marker “bae” usually leads the clause before the subject: bae + subject + verb.',
  },
  long: {
    vi: 'Giới từ “long” luôn đứng ngay trước cụm nơi chốn hoặc thời gian (vd. long wan naet).',
    en: 'Preposition “long” comes directly before the time or place phrase (e.g. long wan naet).',
  },
  'predicate-i': {
    vi: 'Trợ từ vị ngữ “i” đứng giữa chủ ngữ và động từ/tính từ (vd. mifala i gat, i gud).',
    en: 'Predicate marker “i” sits between the subject and the verb or adjective (e.g. mifala i gat, i gud).',
  },
  'stap-em': {
    vi: 'Đặt chủ ngữ trước, sau đó là “stap” (nếu có), động từ đuôi -em/-im, rồi đến tân ngữ.',
    en: 'Place the subject first, then “stap” (if present), the transitive -em/-im verb, and finally the object.',
  },
  tumas: {
    vi: 'Từ nhấn mạnh “tumas” đứng ngay sau từ hoặc cụm mà nó bổ nghĩa.',
    en: 'The intensifier “tumas” follows the word or phrase it emphasizes.',
  },
  compounds: {
    vi: 'Trong từ ghép Bislama, danh từ chính đứng trước và từ bổ nghĩa đứng sau — giống trật tự tiếng Việt.',
    en: 'In Bislama compounds, the head noun comes first and the modifier follows — just like Vietnamese.',
  },
  svo: {
    vi: 'Tiếng Bislama theo trật tự Chủ ngữ + Động từ + Tân ngữ, khá gần với cấu trúc câu tiếng Việt.',
    en: 'Bislama follows Subject + Verb + Object order with modifiers after head nouns, much like Vietnamese.',
  },
};

const CALL_STEP_ORDER: readonly CallStep[] = [
  'greeting',
  'rooms',
  'price',
  'perPerson',
  'stay',
  'confirmed',
  'goodbye',
];

function hashString(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function tokenizeSentence(sentence: string): string[] {
  return sentence
    .trim()
    .split(/\s+/)
    .map((raw) => raw.replace(EDGE_PUNCTUATION, '').trim())
    .filter(Boolean)
    .map((token) => (PROPER_NOUNS.has(token) ? token : token.toLowerCase()));
}

export function scrambleTiles(tokens: readonly string[], seedKey: string): BuilderTile[] {
  const base: BuilderTile[] = tokens.map((text, index) => ({
    id: `t-${index}`,
    text,
  }));
  if (base.length < 2) return base;

  const scrambled = [...base]
    .map((tile, index) => ({
      tile,
      rank: hashString(`${seedKey}:${index}:${tile.text}`),
    }))
    .sort((left, right) => left.rank - right.rank)
    .map(({ tile }) => tile);

  const hasDistinctTokens = new Set(tokens.map((t) => t.toLowerCase())).size > 1;
  const sameAsOriginal = scrambled.every((tile, index) => tile.text.toLowerCase() === tokens[index]?.toLowerCase());

  if (hasDistinctTokens && sameAsOriginal) {
    const swapIdx = scrambled.findIndex((tile) => tile.text.toLowerCase() !== scrambled[0].text.toLowerCase());
    if (swapIdx > 0) {
      [scrambled[0], scrambled[swapIdx]] = [scrambled[swapIdx], scrambled[0]];
    }
  }

  return scrambled;
}

export function detectGrammarPattern(
  tokens: readonly string[],
  sourceKind: BuilderCorpusKind,
): { tag: BuilderGrammarTag; hint: Record<AppLocale, string> } {
  const lower = tokens.map((token) => token.toLowerCase());

  if (lower.includes('blong') || lower.includes('blo')) {
    return { tag: 'blong', hint: GRAMMAR_HINTS.blong };
  }
  if (sourceKind === 'apics') {
    return { tag: 'compounds', hint: GRAMMAR_HINTS.compounds };
  }
  if (lower.includes('bae') || lower.includes('bambae')) {
    return { tag: 'bae', hint: GRAMMAR_HINTS.bae };
  }
  if (lower.includes('long')) {
    return { tag: 'long', hint: GRAMMAR_HINTS.long };
  }
  if (lower.includes('i')) {
    return { tag: 'predicate-i', hint: GRAMMAR_HINTS['predicate-i'] };
  }
  if (
    lower.includes('stap')
    || lower.some((token) => /(?:em|im)$/.test(token) && token.length >= 4 && token !== 'olsem' && token !== 'wanem' && token !== 'kasem')
  ) {
    return { tag: 'stap-em', hint: GRAMMAR_HINTS['stap-em'] };
  }
  if (lower.includes('tumas')) {
    return { tag: 'tumas', hint: GRAMMAR_HINTS.tumas };
  }
  return { tag: 'svo', hint: GRAMMAR_HINTS.svo };
}

function makeItem(params: {
  id: string;
  conceptId?: string;
  fullSentence: string;
  accepted: string[];
  cueVi: string;
  cueEn?: string;
  locale: AppLocale;
  audioUrl?: string;
  attribution: BuilderAttribution;
}): BuilderItem | null {
  const tokens = tokenizeSentence(params.fullSentence);
  if (tokens.length < 2) return null;

  const { tag, hint } = detectGrammarPattern(tokens, params.attribution.kind);
  const cue = params.locale === 'en' && params.cueEn ? params.cueEn : params.cueVi;

  return {
    id: params.id,
    ...(params.conceptId ? { conceptId: params.conceptId } : {}),
    lang: 'bi',
    fullSentence: params.fullSentence,
    accepted: params.accepted.length ? params.accepted : [params.fullSentence],
    tokens,
    tiles: scrambleTiles(tokens, params.id),
    cue,
    cueVi: params.cueVi,
    ...(params.cueEn ? { cueEn: params.cueEn } : {}),
    ...(params.audioUrl ? { audioUrl: params.audioUrl } : {}),
    grammarTag: tag,
    grammarHint: hint,
    attribution: params.attribution,
  };
}

function buildPublishedItems(
  concepts: readonly BundleConcept[],
  locale: AppLocale,
): { sentences: BuilderItem[]; phrases: BuilderItem[] } {
  const sentences: BuilderItem[] = [];
  const phrases: BuilderItem[] = [];

  for (const concept of concepts) {
    if (concept.kind !== 'sentence' && concept.kind !== 'phrase') continue;
    const biExpr = primaryExpression(concept, 'bi');
    const viExpr = primaryExpression(concept, 'vi');
    if (!biExpr?.text || !viExpr?.text) continue;

    const accepted = collectAcceptedAnswers(concept, 'bi');
    const item = makeItem({
      id: `published:${concept.concept_id}`,
      conceptId: concept.concept_id,
      fullSentence: biExpr.text,
      accepted,
      cueVi: viExpr.text,
      cueEn: concept.gloss_en ?? undefined,
      locale,
      audioUrl: biExpr.audio[0]?.url,
      attribution: { kind: 'published', label: 'Yumi Curriculum', license: 'Published curriculum' },
    });
    if (!item) continue;

    if (item.tokens.length >= 3) sentences.push(item);
    else phrases.push(item);
  }

  return { sentences, phrases };
}

function buildPeaceCorpsItems(locale: AppLocale): { clips: BuilderItem[]; replies: BuilderItem[] } {
  const attribution: BuilderAttribution = {
    kind: 'peace_corps',
    label: 'Peace Corps Vanuatu (2010), Lesson 9',
    license: 'Public Domain',
    sourceUrl: peaceCorpsScript,
    audioSourceUrl: peaceCorpsAudio,
  };

  const clips: BuilderItem[] = [];
  for (const step of CALL_STEP_ORDER) {
    const clip = hotelClips[step];
    const item = makeItem({
      id: `peace-corps:clip:${clip.id}`,
      fullSentence: clip.text,
      accepted: [clip.text],
      cueVi: clip.meaning.vi,
      cueEn: clip.meaning.en,
      locale,
      audioUrl: clip.url,
      attribution,
    });
    if (item) clips.push(item);
  }

  const replies: BuilderItem[] = [];
  const seenReplyKeys = new Set<string>();
  let replyIndex = 0;
  for (const step of CALL_STEP_ORDER) {
    for (const reply of callReplies[step]) {
      const key = normalize(reply.text, 'bi');
      if (seenReplyKeys.has(key)) continue;
      seenReplyKeys.add(key);
      replyIndex += 1;
      const item = makeItem({
        id: `peace-corps:reply:${replyIndex}`,
        fullSentence: reply.text,
        accepted: [reply.text],
        cueVi: reply.meaning.vi,
        cueEn: reply.meaning.en,
        locale,
        attribution,
      });
      if (item) replies.push(item);
    }
  }

  return { clips, replies };
}

function buildApicsItems(locale: AppLocale): BuilderItem[] {
  const items: BuilderItem[] = [];
  for (const entry of compoundDeck) {
    if (!entry.word.includes(' ')) continue;
    const item = makeItem({
      id: `apics:${entry.source}`,
      fullSentence: entry.word,
      accepted: [entry.word],
      cueVi: entry.meaning.vi,
      cueEn: entry.meaning.en,
      locale,
      attribution: {
        kind: 'apics',
        label: `APiCS Bislama ${entry.source}`,
        license: 'CC BY 4.0',
        sourceUrl: `${APICS_SENTENCE_BASE}${entry.source}`,
        licenseUrl: APICS_LICENSE_URL,
      },
    });
    if (item) items.push(item);
  }
  return items;
}

function interleaveByCorpus(items: readonly BuilderItem[]): BuilderItem[] {
  const buckets: BuilderItem[][] = [
    items.filter((item) => item.attribution.kind === 'published'),
    items.filter((item) => item.attribution.kind === 'peace_corps'),
    items.filter((item) => item.attribution.kind === 'apics'),
  ];
  const ordered: BuilderItem[] = [];

  while (buckets.some((bucket) => bucket.length > 0)) {
    for (const bucket of buckets) {
      const next = bucket.shift();
      if (next) ordered.push(next);
    }
  }

  return ordered;
}

export function buildBuilderDeck(options: BuildBuilderDeckOptions = {}): BuilderItem[] {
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

  const { sentences, phrases } = buildPublishedItems(dedupedConcepts, locale);
  const published = [...shuffleFn(sentences), ...shuffleFn(phrases)];

  const { clips, replies } = buildPeaceCorpsItems(locale);
  // Prefer clips with audio and replies shorter than ten tokens.
  const conciseReplies = replies.filter((item) => item.tokens.length <= 9);
  const longerReplies = replies.filter((item) => item.tokens.length > 9);
  const peaceCorps = [...shuffleFn(clips), ...shuffleFn(conciseReplies), ...shuffleFn(longerReplies)];

  const apics = shuffleFn(buildApicsItems(locale));

  const unique: BuilderItem[] = [];
  const seenSentences = new Set<string>();
  for (const item of [...published, ...peaceCorps, ...apics]) {
    const key = normalize(item.fullSentence, 'bi');
    if (seenSentences.has(key)) continue;
    seenSentences.add(key);
    unique.push(item);
  }

  return interleaveByCorpus(unique).slice(0, limit);
}

export function startBuilderRound(items: readonly BuilderItem[]): BuilderRound {
  const list = [...items];
  return {
    items: list,
    index: 0,
    selectedTileIds: [],
    lastEvaluation: null,
    evaluations: [],
    completed: list.length === 0,
  };
}

export function selectBuilderTile(round: BuilderRound, tileId: string): BuilderRound {
  const current = round.items[round.index];
  if (!current || round.completed || round.lastEvaluation) return round;
  if (round.selectedTileIds.includes(tileId)) return round;
  if (!current.tiles.some((tile) => tile.id === tileId)) return round;
  return { ...round, selectedTileIds: [...round.selectedTileIds, tileId] };
}

export function removeBuilderTile(round: BuilderRound, tileId: string): BuilderRound {
  if (round.completed || round.lastEvaluation) return round;
  if (!round.selectedTileIds.includes(tileId)) return round;
  return {
    ...round,
    selectedTileIds: round.selectedTileIds.filter((id) => id !== tileId),
  };
}

export function undoBuilderTile(round: BuilderRound): BuilderRound {
  if (round.completed || round.lastEvaluation || round.selectedTileIds.length === 0) return round;
  return { ...round, selectedTileIds: round.selectedTileIds.slice(0, -1) };
}

export function clearBuilderTiles(round: BuilderRound): BuilderRound {
  if (round.completed || round.lastEvaluation || round.selectedTileIds.length === 0) return round;
  return { ...round, selectedTileIds: [] };
}

export function assembleBuilderAnswer(item: BuilderItem, selectedTileIds: readonly string[]): string {
  const byId = new Map(item.tiles.map((tile) => [tile.id, tile.text]));
  return selectedTileIds
    .map((id) => byId.get(id))
    .filter((text): text is string => typeof text === 'string')
    .join(' ');
}

export function submitBuilderAnswer(round: BuilderRound): BuilderRound {
  const current = round.items[round.index];
  if (!current || round.completed || round.lastEvaluation || round.selectedTileIds.length === 0) {
    return round;
  }

  const submitted = assembleBuilderAnswer(current, round.selectedTileIds);
  const grade = gradeAnswer({
    answer: submitted,
    accepted: current.accepted,
    lang: 'bi',
    exerciseType: 'word_bank',
  });

  const evaluation: BuilderEvaluation = {
    itemId: current.id,
    submitted,
    selectedTileIds: [...round.selectedTileIds],
    grade,
    passed: grade.verdict === 'correct',
    isWordOrderSwap: grade.isWordOrderSwap,
  };

  return {
    ...round,
    lastEvaluation: evaluation,
    evaluations: [...round.evaluations, evaluation],
  };
}

export function advanceBuilderRound(round: BuilderRound): BuilderRound {
  if (round.completed || !round.lastEvaluation) return round;
  const nextIndex = round.index + 1;
  if (nextIndex >= round.items.length) {
    return {
      ...round,
      index: nextIndex,
      selectedTileIds: [],
      lastEvaluation: null,
      completed: true,
    };
  }
  return {
    ...round,
    index: nextIndex,
    selectedTileIds: [],
    lastEvaluation: null,
  };
}

export function summarizeBuilderRound(round: BuilderRound): BuilderSummary {
  const total = round.evaluations.length;
  let correct = 0;
  let wordOrderSwaps = 0;

  for (const evaluation of round.evaluations) {
    if (evaluation.passed) correct += 1;
    if (evaluation.isWordOrderSwap) wordOrderSwaps += 1;
  }

  const seenAttribution = new Set<string>();
  const attributions: BuilderAttribution[] = [];
  for (const item of round.items) {
    const key = `${item.attribution.kind}:${item.attribution.sourceUrl ?? item.attribution.label}`;
    if (seenAttribution.has(key)) continue;
    seenAttribution.add(key);
    attributions.push(item.attribution);
  }

  return {
    total,
    correct,
    wordOrderSwaps,
    accuracy: total ? correct / total : 0,
    attributions,
  };
}
