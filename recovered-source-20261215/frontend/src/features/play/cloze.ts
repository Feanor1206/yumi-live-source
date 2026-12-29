import { gradeAnswer, type GradeResult } from '@/features/grading/grade';
import {
  buildClozeDeck,
  type BuildClozeDeckOptions,
  type ClozeAttribution,
  type ClozeCorpusKind,
  type ClozeItem,
} from './cloze-deck';

export {
  buildClozeDeck,
  type BuildClozeDeckOptions,
  type ClozeAttribution,
  type ClozeCorpusKind,
  type ClozeItem,
};

export type ClozeInputMode = 'choice' | 'type';

export type ClozeEvaluation = {
  itemId: string;
  submitted: string;
  mode: ClozeInputMode;
  grade: GradeResult;
  passed: boolean;
};

export type ClozeRound = {
  items: ClozeItem[];
  index: number;
  mode: ClozeInputMode;
  lastEvaluation: ClozeEvaluation | null;
  evaluations: ClozeEvaluation[];
  completed: boolean;
};

export type ClozeSummary = {
  total: number;
  passed: number;
  exact: number;
  almost: number;
  accuracy: number;
  attributions: ClozeAttribution[];
};

export function gradeClozeAnswer(
  item: ClozeItem,
  answer: string,
  mode: ClozeInputMode,
): ClozeEvaluation {
  const grade = gradeAnswer({
    answer,
    accepted: item.accepted,
    lang: item.lang,
    exerciseType: mode === 'choice' ? 'word_bank' : 'translate_typing',
  });
  return {
    itemId: item.id,
    submitted: answer,
    mode,
    grade,
    passed: grade.verdict === 'correct' || grade.verdict === 'almost',
  };
}

export function startClozeRound(items: readonly ClozeItem[], mode: ClozeInputMode = 'choice'): ClozeRound {
  const list = [...items];
  return {
    items: list,
    index: 0,
    mode,
    lastEvaluation: null,
    evaluations: [],
    completed: list.length === 0,
  };
}

export function setClozeMode(round: ClozeRound, mode: ClozeInputMode): ClozeRound {
  if (round.mode === mode) return round;
  return { ...round, mode };
}

export function submitClozeAnswer(round: ClozeRound, answer: string): ClozeRound {
  const current = round.items[round.index];
  if (!current || round.completed || round.lastEvaluation) return round;

  const evaluation = gradeClozeAnswer(current, answer, round.mode);
  return {
    ...round,
    lastEvaluation: evaluation,
    evaluations: [...round.evaluations, evaluation],
  };
}

export function advanceClozeRound(round: ClozeRound): ClozeRound {
  if (round.completed || !round.lastEvaluation) return round;
  const nextIndex = round.index + 1;
  if (nextIndex >= round.items.length) {
    return { ...round, index: nextIndex, lastEvaluation: null, completed: true };
  }
  return { ...round, index: nextIndex, lastEvaluation: null };
}

export function summarizeClozeRound(round: ClozeRound): ClozeSummary {
  const total = round.evaluations.length;
  let passed = 0;
  let exact = 0;
  let almost = 0;

  for (const evaluation of round.evaluations) {
    if (evaluation.passed) passed += 1;
    if (evaluation.grade.verdict === 'correct') exact += 1;
    else if (evaluation.grade.verdict === 'almost') almost += 1;
  }

  const seenAttribution = new Set<string>();
  const attributions: ClozeAttribution[] = [];
  for (const item of round.items) {
    const key = `${item.attribution.kind}:${item.attribution.sourceUrl ?? item.attribution.label}`;
    if (seenAttribution.has(key)) continue;
    seenAttribution.add(key);
    attributions.push(item.attribution);
  }

  return {
    total,
    passed,
    exact,
    almost,
    accuracy: total ? passed / total : 0,
    attributions,
  };
}
