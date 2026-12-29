import { gradeAnswer, type GradeResult } from '@/features/grading/grade';
import { formatMnemonicHint, type MnemonicEntry } from '@/features/study/mnemonics';
import { APICS_SENTENCE_BASE, deterministicOrder } from './deck-utils';
import {
  buildRecallDeck,
  buildRecallSkeleton,
  buildRecallVowelPattern,
  type BuildRecallDeckOptions,
  type RecallCard,
  type RecallDeckResult,
  type RecallDirection,
  type RecallSource,
} from './recall-deck';
import {
  readRecallBest,
  saveRecallBest,
  type RecallPersonalBest,
  type RecallScoreSnapshot,
} from './recall-storage';

export {
  APICS_SENTENCE_BASE,
  buildRecallDeck,
  buildRecallSkeleton,
  buildRecallVowelPattern,
  readRecallBest,
  saveRecallBest,
  type BuildRecallDeckOptions,
  type RecallCard,
  type RecallDeckResult,
  type RecallDirection,
  type RecallPersonalBest,
  type RecallScoreSnapshot,
  type RecallSource,
};

export type ConfidenceLevel = 'sure' | 'shaky' | 'guessing';
export type RecallHintTier = 0 | 1 | 2 | 3;

const MAX_REQUEUE_PER_CONCEPT = 2;

export type RecallHint =
  | { tier: 0; kind: 'none' }
  | { tier: 1; kind: 'skeleton'; masked: string }
  | { tier: 2; kind: 'mnemonic'; mnemonicText: string; keyword: string; imagery: string }
  | { tier: 2; kind: 'pattern'; pattern: string }
  | { tier: 3; kind: 'choices'; choices: string[] };

export type RecallAttemptFeedback = {
  cardId: string;
  conceptId: string;
  confidence: ConfidenceLevel;
  hintTierUsed: RecallHintTier;
  grade: GradeResult;
  isBreakthrough: boolean;
  requeued: boolean;
  requeueLag: number | null;
  unassistedRecovery: boolean;
};

export type RecallSprint = {
  queue: RecallCard[];
  index: number;
  hintTier: RecallHintTier;
  lastFeedback: RecallAttemptFeedback | null;
  history: RecallAttemptFeedback[];
  breakthroughConceptIds: string[];
  completed: boolean;
};

export type RecallCalibrationReport = {
  totalAttempts: number;
  uniqueConcepts: number;
  correctCount: number;
  almostCount: number;
  incorrectCount: number;
  accuracy: number;
  sureTotal: number;
  sureHits: number;
  breakthroughsCaught: number;
  unassistedRecoveries: number;
  longestUnassistedStreak: number;
  breakthroughConceptIds: string[];
};

export function startRecallSprint(cards: readonly RecallCard[]): RecallSprint {
  const queue = [...cards];
  return {
    queue,
    index: 0,
    hintTier: 0,
    lastFeedback: null,
    history: [],
    breakthroughConceptIds: [],
    completed: queue.length === 0,
  };
}

function nextRecallHintTier(tier: RecallHintTier): RecallHintTier {
  if (tier === 0) return 1;
  if (tier === 1) return 2;
  return 3;
}

export function requestRecallHint(sprint: RecallSprint): RecallSprint {
  if (sprint.completed || sprint.lastFeedback) return sprint;
  return { ...sprint, hintTier: nextRecallHintTier(sprint.hintTier) };
}

export function buildRecallHint(
  card: RecallCard,
  tier: RecallHintTier,
  mnemonic?: Pick<MnemonicEntry, 'keyword' | 'imagery'> | null,
): RecallHint {
  if (tier === 0) return { tier: 0, kind: 'none' };
  if (tier === 1) return { tier: 1, kind: 'skeleton', masked: buildRecallSkeleton(card.answer) };

  if (tier === 2) {
    const hasMnemonic = Boolean(mnemonic && (mnemonic.keyword.trim() || mnemonic.imagery.trim()));
    if (mnemonic && hasMnemonic) {
      return {
        tier: 2,
        kind: 'mnemonic',
        mnemonicText: formatMnemonicHint(mnemonic),
        keyword: mnemonic.keyword.trim(),
        imagery: mnemonic.imagery.trim(),
      };
    }
    return { tier: 2, kind: 'pattern', pattern: buildRecallVowelPattern(card.answer) };
  }

  return {
    tier: 3,
    kind: 'choices',
    choices: deterministicOrder([card.answer, ...card.distractors.slice(0, 3)], card.cardId),
  };
}

function applyRecallGrading(
  sprint: RecallSprint,
  answer: string,
  confidence: ConfidenceLevel,
  exerciseType: 'translate_typing' | 'word_bank',
): RecallSprint {
  const card = sprint.queue[sprint.index];
  if (!card || sprint.completed || sprint.lastFeedback) return sprint;

  const grade = gradeAnswer({
    answer,
    accepted: card.accepted,
    lang: card.answerLang,
    exerciseType,
  });

  const isBreakthrough = confidence === 'sure' && grade.verdict === 'incorrect';
  const unassisted = sprint.hintTier === 0;
  const passed = grade.verdict === 'correct' || grade.verdict === 'almost';
  const unassistedRecovery = card.requeueCount > 0 && passed && unassisted;

  // Wait two cards, then four. Stop after an unaided answer or the retry limit.
  const needsRequeue = (!passed || !unassisted) && card.requeueCount < MAX_REQUEUE_PER_CONCEPT;
  const requeueLag = needsRequeue ? (card.requeueCount === 0 ? 2 : 4) : null;

  const nextQueue = [...sprint.queue];
  if (needsRequeue && requeueLag !== null) {
    const insertAt = Math.min(nextQueue.length, sprint.index + 1 + requeueLag);
    const nextRequeueCount = card.requeueCount + 1;
    nextQueue.splice(insertAt, 0, {
      ...card,
      cardId: `${card.conceptId}:requeue-${nextRequeueCount}`,
      requeueCount: nextRequeueCount,
      isBreakthroughRetry: card.isBreakthroughRetry || isBreakthrough,
    });
  }

  const feedback: RecallAttemptFeedback = {
    cardId: card.cardId,
    conceptId: card.conceptId,
    confidence,
    hintTierUsed: sprint.hintTier,
    grade,
    isBreakthrough,
    requeued: needsRequeue,
    requeueLag,
    unassistedRecovery,
  };

  const breakthroughConceptIds = isBreakthrough && !sprint.breakthroughConceptIds.includes(card.conceptId)
    ? [...sprint.breakthroughConceptIds, card.conceptId]
    : sprint.breakthroughConceptIds;

  return {
    ...sprint,
    queue: nextQueue,
    lastFeedback: feedback,
    history: [...sprint.history, feedback],
    breakthroughConceptIds,
  };
}

export function submitRecallAnswer(
  sprint: RecallSprint,
  answer: string,
  confidence: ConfidenceLevel = 'shaky',
): RecallSprint {
  return applyRecallGrading(sprint, answer, confidence, 'translate_typing');
}

export function selectRecallChoice(
  sprint: RecallSprint,
  choice: string,
  confidence: ConfidenceLevel = 'guessing',
): RecallSprint {
  const withTier3: RecallSprint = sprint.hintTier < 3 ? { ...sprint, hintTier: 3 } : sprint;
  return applyRecallGrading(withTier3, choice, confidence, 'word_bank');
}

export function advanceRecallSprint(sprint: RecallSprint): RecallSprint {
  if (sprint.completed || !sprint.lastFeedback) return sprint;
  const nextIndex = sprint.index + 1;
  if (nextIndex >= sprint.queue.length) {
    return { ...sprint, index: nextIndex, hintTier: 0, lastFeedback: null, completed: true };
  }
  return { ...sprint, index: nextIndex, hintTier: 0, lastFeedback: null };
}

export function summarizeRecallSprint(sprint: RecallSprint): RecallCalibrationReport {
  const totalAttempts = sprint.history.length;
  const uniqueConceptIds = new Set(sprint.history.map((item) => item.conceptId));

  let correctCount = 0;
  let almostCount = 0;
  let incorrectCount = 0;
  let sureTotal = 0;
  let sureHits = 0;
  let breakthroughsCaught = 0;
  let unassistedRecoveries = 0;
  let currentUnassistedStreak = 0;
  let longestUnassistedStreak = 0;

  for (const attempt of sprint.history) {
    if (attempt.grade.verdict === 'correct') correctCount += 1;
    else if (attempt.grade.verdict === 'almost') almostCount += 1;
    else incorrectCount += 1;

    const unassistedPass = attempt.grade.verdict !== 'incorrect' && attempt.hintTierUsed === 0;
    if (unassistedPass) {
      currentUnassistedStreak += 1;
      if (currentUnassistedStreak > longestUnassistedStreak) {
        longestUnassistedStreak = currentUnassistedStreak;
      }
    } else {
      currentUnassistedStreak = 0;
    }

    if (attempt.confidence === 'sure') {
      sureTotal += 1;
      if (unassistedPass) sureHits += 1;
    }
    if (attempt.isBreakthrough) breakthroughsCaught += 1;
    if (attempt.unassistedRecovery) unassistedRecoveries += 1;
  }

  return {
    totalAttempts,
    uniqueConcepts: uniqueConceptIds.size,
    correctCount,
    almostCount,
    incorrectCount,
    accuracy: totalAttempts ? (correctCount + almostCount) / totalAttempts : 0,
    sureTotal,
    sureHits,
    breakthroughsCaught,
    unassistedRecoveries,
    longestUnassistedStreak,
    breakthroughConceptIds: sprint.breakthroughConceptIds,
  };
}
