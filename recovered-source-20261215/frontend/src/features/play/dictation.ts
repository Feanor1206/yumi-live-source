import type { components as Content } from '@/api/generated/content';
import {
  collectAcceptedAnswers,
  gradeAnswer,
  normalize,
  type GradeLang,
  type GradeResult,
} from '@/features/grading/grade';
import { deterministicOrder, maskInitials, primaryExpression, wordsOf } from './deck-utils';
import { shuffle } from './shuffle';
import { hotelClips, peaceCorpsAudio, peaceCorpsScript } from './voice-clips';

type BundleConcept = Content['schemas']['BundleConcept'];

export type DictationSourceKind = 'peace_corps' | 'published';
export type DictationInputMode = 'type' | 'bank';

export type DictationAttribution = {
  kind: DictationSourceKind;
  label: string;
  license: string;
  sourceUrl?: string;
  audioSourceUrl?: string;
};

export type DictationItem = {
  id: string;
  lang: GradeLang;
  text: string;
  accepted: string[];
  meaning: { vi: string; en: string };
  audioUrl: string;
  tokens: string[];
  bankTokens: string[];
  wordCount: number;
  initialMask: string;
  attribution: DictationAttribution;
};

export type DictationEvaluation = {
  itemId: string;
  submitted: string;
  mode: DictationInputMode;
  grade: GradeResult;
  passed: boolean;
  replays: number;
  slowReplays: number;
  hintLevel: 0 | 1 | 2;
};

export type DictationRound = {
  items: DictationItem[];
  index: number;
  mode: DictationInputMode;
  hintLevel: 0 | 1 | 2;
  replays: number;
  slowReplays: number;
  evaluations: DictationEvaluation[];
  lastEvaluation: DictationEvaluation | null;
  completed: boolean;
};

export type DictationSummary = {
  total: number;
  passed: number;
  exact: number;
  accuracy: number;
  totalReplays: number;
  slowReplays: number;
  hintsUsed: number;
  attributions: DictationAttribution[];
};

export type BuildDictationDeckOptions = {
  concepts?: readonly BundleConcept[];
  shuffleFn?: <T>(entries: readonly T[]) => T[];
};

const TRIM_EDGE_PUNCTUATION = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;

export function extractDictationTokens(text: string): string[] {
  return wordsOf(text)
    .map((word) => word.replace(TRIM_EDGE_PUNCTUATION, ''))
    .filter(Boolean);
}

function buildScrambledBank(tokens: readonly string[], seedKey: string): string[] {
  if (tokens.length < 2) return [...tokens];
  const ordered = deterministicOrder(tokens, seedKey);
  const sameOrder = ordered.every((token, index) => token === tokens[index]);
  if (!sameOrder) return ordered;
  // A shuffle can return the original order. Swap two distinct tiles if it does.
  if (new Set(tokens).size < 2) return ordered;
  const [first, ...rest] = ordered;
  return first ? [...rest, first] : ordered;
}

export function buildDictationDeck(options: BuildDictationDeckOptions = {}): DictationItem[] {
  const shuffleFn = options.shuffleFn ?? shuffle;
  const items: DictationItem[] = [];
  const seenKeys = new Set<string>();

  const peaceCorpsAttribution: DictationAttribution = {
    kind: 'peace_corps',
    label: 'Peace Corps Vanuatu (2010), Lesson 9',
    license: 'Public Domain',
    sourceUrl: peaceCorpsScript,
    audioSourceUrl: peaceCorpsAudio,
  };

  // All seven Bislama recordings from Peace Corps Vanuatu Lesson 9.
  for (const clip of Object.values(hotelClips)) {
    const key = `${clip.lang}:${normalize(clip.text, clip.lang)}:${clip.url}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const tokens = extractDictationTokens(clip.text);
    items.push({
      id: `peace-corps:${clip.id}`,
      lang: clip.lang,
      text: clip.text,
      accepted: [clip.text],
      meaning: { vi: clip.meaning.vi, en: clip.meaning.en },
      audioUrl: clip.url,
      tokens,
      bankTokens: buildScrambledBank(tokens, `dictation:peace-corps:${clip.id}`),
      wordCount: tokens.length,
      initialMask: maskInitials(clip.text),
      attribution: peaceCorpsAttribution,
    });
  }

  const publishedItems: DictationItem[] = [];
  for (const concept of options.concepts ?? []) {
    const biExpr = primaryExpression(concept, 'bi');
    const viExpr = primaryExpression(concept, 'vi');
    const audioUrl = biExpr?.audio[0]?.url?.trim();
    if (!biExpr?.text || !audioUrl) continue;

    const key = `bi:${normalize(biExpr.text, 'bi')}:${audioUrl}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const tokens = extractDictationTokens(biExpr.text);
    if (tokens.length === 0) continue;

    const accepted = collectAcceptedAnswers(concept, 'bi');
    publishedItems.push({
      id: `published:${concept.concept_id}`,
      lang: 'bi',
      text: biExpr.text,
      accepted: accepted.length ? accepted : [biExpr.text],
      meaning: {
        vi: viExpr?.text ?? concept.gloss_en ?? biExpr.text,
        en: concept.gloss_en ?? viExpr?.text ?? biExpr.text,
      },
      audioUrl,
      tokens,
      bankTokens: buildScrambledBank(tokens, `dictation:published:${concept.concept_id}`),
      wordCount: tokens.length,
      initialMask: maskInitials(biExpr.text),
      attribution: {
        kind: 'published',
        label: 'Yumi Curriculum',
        license: 'Published curriculum',
      },
    });
  }

  return shuffleFn([...items, ...publishedItems]);
}

export function startDictationRound(
  items: readonly DictationItem[],
  mode: DictationInputMode = 'type',
): DictationRound {
  return {
    items: [...items],
    index: 0,
    mode,
    hintLevel: 0,
    replays: 0,
    slowReplays: 0,
    evaluations: [],
    lastEvaluation: null,
    completed: items.length === 0,
  };
}

export function setDictationMode(round: DictationRound, mode: DictationInputMode): DictationRound {
  if (round.mode === mode || round.lastEvaluation) return round;
  return { ...round, mode };
}

export function recordDictationReplay(round: DictationRound, rate: 1 | 0.75): DictationRound {
  return {
    ...round,
    replays: round.replays + 1,
    slowReplays: rate === 0.75 ? round.slowReplays + 1 : round.slowReplays,
  };
}

export function revealDictationHint(round: DictationRound): DictationRound {
  if (round.completed || round.lastEvaluation || round.hintLevel >= 2) return round;
  const nextHintLevel: 0 | 1 | 2 = round.hintLevel === 0 ? 1 : 2;
  return {
    ...round,
    hintLevel: nextHintLevel,
  };
}

export function gradeDictationAnswer(item: DictationItem, submitted: string): {
  grade: GradeResult;
  passed: boolean;
} {
  const grade = gradeAnswer({
    answer: submitted,
    accepted: item.accepted,
    lang: item.lang,
    exerciseType: 'listen_type',
  });
  return {
    grade,
    passed: grade.verdict === 'correct' || grade.verdict === 'almost',
  };
}

export function submitDictationAnswer(round: DictationRound, submitted: string): DictationRound {
  if (round.completed || round.lastEvaluation) return round;
  const current = round.items[round.index];
  if (!current) return round;

  const { grade, passed } = gradeDictationAnswer(current, submitted);
  const evaluation: DictationEvaluation = {
    itemId: current.id,
    submitted,
    mode: round.mode,
    grade,
    passed,
    replays: round.replays,
    slowReplays: round.slowReplays,
    hintLevel: round.hintLevel,
  };

  return {
    ...round,
    evaluations: [...round.evaluations, evaluation],
    lastEvaluation: evaluation,
  };
}

export function advanceDictationRound(round: DictationRound): DictationRound {
  if (round.completed) return round;
  const nextIndex = round.index + 1;
  if (nextIndex >= round.items.length) {
    return {
      ...round,
      index: round.items.length,
      lastEvaluation: null,
      completed: true,
    };
  }
  return {
    ...round,
    index: nextIndex,
    hintLevel: 0,
    replays: 0,
    slowReplays: 0,
    lastEvaluation: null,
  };
}

export function summarizeDictationRound(round: DictationRound): DictationSummary {
  const total = round.evaluations.length;
  const passed = round.evaluations.filter((entry) => entry.passed).length;
  const exact = round.evaluations.filter((entry) => entry.grade.verdict === 'correct').length;
  const totalReplays = round.evaluations.reduce((sum, entry) => sum + entry.replays, 0);
  const slowReplays = round.evaluations.reduce((sum, entry) => sum + entry.slowReplays, 0);
  const hintsUsed = round.evaluations.reduce((sum, entry) => sum + entry.hintLevel, 0);

  const seenAttr = new Set<string>();
  const attributions: DictationAttribution[] = [];
  for (const item of round.items) {
    const key = `${item.attribution.kind}:${item.attribution.sourceUrl ?? item.attribution.label}`;
    if (seenAttr.has(key)) continue;
    seenAttr.add(key);
    attributions.push(item.attribution);
  }

  return {
    total,
    passed,
    exact,
    accuracy: total > 0 ? passed / total : 0,
    totalReplays,
    slowReplays,
    hintsUsed,
    attributions,
  };
}
