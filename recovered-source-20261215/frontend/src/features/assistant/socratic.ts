import {
  gradeAnswer,
  isWordOrderSwap,
  normalize,
  stripDiacritics,
  type GradeLang,
  type GradeResult,
} from '@/features/grading/grade';
import { deterministicOrder, maskInitials, wordsOf } from '@/features/play/deck-utils';
import {
  buildMicroQuizDeck,
  type BuildMicroQuizOptions,
  type SocraticDeckSource,
  type SocraticItem,
  type SocraticMorphemeHint,
  type SocraticSeed,
} from './socratic-deck';
import type { YumiPose } from './types';

export {
  buildMicroQuizDeck,
  maskInitials,
  type BuildMicroQuizOptions,
  type SocraticDeckSource,
  type SocraticItem,
  type SocraticMorphemeHint,
  type SocraticSeed,
};

export type SocraticHintLevel = 0 | 1 | 2 | 3 | 4;
export type SocraticErrorKind = 'exact' | 'vi_diacritics' | 'word_order' | 'bi_near_typo' | 'wrong';
export type SocraticOutcome = 'independent' | 'scaffolded' | 'revealed';

export type SocraticHint =
  | { level: 0; kind: 'unassisted' }
  | {
    level: 1;
    kind: 'morpheme' | 'structure';
    wordCount: number;
    letterCounts: number[];
    partMeanings?: string[];
    parts?: SocraticMorphemeHint[];
  }
  | {
    level: 2;
    kind: 'masked';
    masked: string;
    audioUrl?: string;
  }
  | {
    level: 3;
    kind: 'choices';
    choices: string[];
  }
  | {
    level: 4;
    kind: 'reveal';
    answer: string;
    acceptedVariants: string[];
    parts?: SocraticMorphemeHint[];
    explanation?: string;
    audioUrl?: string;
    sourceUrl?: string;
    sourceLabel?: string;
  };

export type SocraticEvaluation = {
  passed: boolean;
  errorKind: SocraticErrorKind;
  selfRepairPrompt: boolean;
  pose: YumiPose;
  grade: GradeResult;
};

export type SocraticItemRecord = {
  itemId: string;
  prompt: string;
  answer: string;
  answerLang: GradeLang;
  outcome: SocraticOutcome;
  maxHintUsed: SocraticHintLevel;
  attempts: number;
};

export type SocraticSession = {
  items: SocraticItem[];
  index: number;
  hintLevel: SocraticHintLevel;
  attemptsOnCurrent: number;
  lastEvaluation: SocraticEvaluation | null;
  resolved: boolean;
  records: SocraticItemRecord[];
  completed: boolean;
};

export type SocraticReport = {
  total: number;
  independent: number;
  scaffolded: number;
  revealed: number;
  masteryRate: number;
  pose: YumiPose;
};

export function evaluateSocraticAttempt(item: SocraticItem, answer: string): SocraticEvaluation {
  const grade = gradeAnswer({
    answer,
    accepted: item.accepted,
    lang: item.answerLang,
    exerciseType: 'translate_typing',
  });

  if (grade.verdict === 'correct') {
    return { passed: true, errorKind: 'exact', selfRepairPrompt: false, pose: 'proud', grade };
  }

  if (grade.code === 'WRONG_DIACRITICS') {
    return { passed: false, errorKind: 'vi_diacritics', selfRepairPrompt: true, pose: 'curious', grade };
  }

  if (grade.code === 'TYPO') {
    return { passed: false, errorKind: 'bi_near_typo', selfRepairPrompt: true, pose: 'curious', grade };
  }

  const swappedWithDiacriticsStripped = item.answerLang === 'vi'
    && item.accepted.some((candidate) => isWordOrderSwap(
      stripDiacritics(grade.normalizedAnswer),
      stripDiacritics(normalize(candidate, 'vi')),
    ));

  if (grade.isWordOrderSwap || swappedWithDiacriticsStripped) {
    return { passed: false, errorKind: 'word_order', selfRepairPrompt: true, pose: 'curious', grade };
  }

  return { passed: false, errorKind: 'wrong', selfRepairPrompt: false, pose: 'curious', grade };
}

export function buildHint(item: SocraticItem, level: SocraticHintLevel): SocraticHint {
  if (level === 0) return { level: 0, kind: 'unassisted' };

  if (level === 1) {
    const words = wordsOf(item.answer);
    const letterCounts = words.map((word) => Array.from(word.replace(/[^\p{L}\p{N}]/gu, '')).length);
    if (item.morphemeParts?.length) {
      return {
        level: 1,
        kind: 'morpheme',
        wordCount: words.length,
        letterCounts,
        partMeanings: item.morphemeParts.map((part) => part.meaning),
        parts: item.morphemeParts,
      };
    }
    return { level: 1, kind: 'structure', wordCount: words.length, letterCounts };
  }

  if (level === 2) {
    return {
      level: 2,
      kind: 'masked',
      masked: maskInitials(item.answer),
      ...(item.audioUrl ? { audioUrl: item.audioUrl } : {}),
    };
  }

  if (level === 3) {
    return {
      level: 3,
      kind: 'choices',
      choices: deterministicOrder([item.answer, ...item.distractors.slice(0, 2)], item.id),
    };
  }

  const primaryNorm = normalize(item.answer, item.answerLang);
  const acceptedVariants = item.accepted.filter(
    (candidate) => normalize(candidate, item.answerLang) !== primaryNorm,
  );

  return {
    level: 4,
    kind: 'reveal',
    answer: item.answer,
    acceptedVariants,
    ...(item.morphemeParts?.length ? { parts: item.morphemeParts } : {}),
    ...(item.explanation ? { explanation: item.explanation } : {}),
    ...(item.audioUrl ? { audioUrl: item.audioUrl } : {}),
    ...(item.sourceUrl ? { sourceUrl: item.sourceUrl } : {}),
    ...(item.sourceLabel ? { sourceLabel: item.sourceLabel } : {}),
  };
}

export function startSocraticSession(items: readonly SocraticItem[]): SocraticSession {
  const list = [...items];
  return {
    items: list,
    index: 0,
    hintLevel: 0,
    attemptsOnCurrent: 0,
    lastEvaluation: null,
    resolved: false,
    records: [],
    completed: list.length === 0,
  };
}

function nextHintLevel(current: SocraticHintLevel): SocraticHintLevel {
  if (current === 0) return 1;
  if (current === 1) return 2;
  if (current === 2) return 3;
  return 4;
}

export function requestSocraticHint(session: SocraticSession): SocraticSession {
  const current = session.items[session.index];
  if (!current || session.completed || session.resolved) return session;

  const elevated = nextHintLevel(session.hintLevel);
  if (elevated === 4) {
    return {
      ...session,
      hintLevel: 4,
      resolved: true,
      records: [
        ...session.records,
        {
          itemId: current.id,
          prompt: current.prompt,
          answer: current.answer,
          answerLang: current.answerLang,
          outcome: 'revealed',
          maxHintUsed: 4,
          attempts: session.attemptsOnCurrent,
        },
      ],
    };
  }

  return { ...session, hintLevel: elevated };
}

export function submitSocraticAnswer(session: SocraticSession, answer: string): SocraticSession {
  const current = session.items[session.index];
  if (!current || session.completed || session.resolved) return session;

  const evaluation = evaluateSocraticAttempt(current, answer);
  const attempts = session.attemptsOnCurrent + 1;

  if (evaluation.passed) {
    const outcome: SocraticOutcome = session.hintLevel === 0 ? 'independent' : 'scaffolded';
    return {
      ...session,
      attemptsOnCurrent: attempts,
      lastEvaluation: evaluation,
      resolved: true,
      records: [
        ...session.records,
        {
          itemId: current.id,
          prompt: current.prompt,
          answer: current.answer,
          answerLang: current.answerLang,
          outcome,
          maxHintUsed: session.hintLevel,
          attempts,
        },
      ],
    };
  }

  return { ...session, attemptsOnCurrent: attempts, lastEvaluation: evaluation };
}

export function selectSocraticChoice(session: SocraticSession, choice: string): SocraticSession {
  const current = session.items[session.index];
  if (!current || session.completed || session.resolved) return session;

  const grade = gradeAnswer({
    answer: choice,
    accepted: current.accepted,
    lang: current.answerLang,
    exerciseType: 'word_bank',
  });
  const passed = grade.verdict === 'correct';
  const attempts = session.attemptsOnCurrent + 1;
  const evaluation: SocraticEvaluation = {
    passed,
    errorKind: passed ? 'exact' : 'wrong',
    selfRepairPrompt: false,
    pose: passed ? 'proud' : 'curious',
    grade,
  };

  if (passed) {
    const usedHint: SocraticHintLevel = session.hintLevel < 3 ? 3 : session.hintLevel;
    return {
      ...session,
      hintLevel: usedHint,
      attemptsOnCurrent: attempts,
      lastEvaluation: evaluation,
      resolved: true,
      records: [
        ...session.records,
        {
          itemId: current.id,
          prompt: current.prompt,
          answer: current.answer,
          answerLang: current.answerLang,
          outcome: 'scaffolded',
          maxHintUsed: usedHint,
          attempts,
        },
      ],
    };
  }

  return { ...session, attemptsOnCurrent: attempts, lastEvaluation: evaluation };
}

export function advanceSocraticItem(session: SocraticSession): SocraticSession {
  if (session.completed || !session.resolved) return session;
  const nextIndex = session.index + 1;
  if (nextIndex >= session.items.length) {
    return {
      ...session,
      index: nextIndex,
      hintLevel: 0,
      attemptsOnCurrent: 0,
      lastEvaluation: null,
      resolved: false,
      completed: true,
    };
  }

  return {
    ...session,
    index: nextIndex,
    hintLevel: 0,
    attemptsOnCurrent: 0,
    lastEvaluation: null,
    resolved: false,
  };
}

export function summarizeSocraticSession(session: SocraticSession): SocraticReport {
  const total = session.records.length;
  let independent = 0;
  let scaffolded = 0;
  let revealed = 0;

  for (const record of session.records) {
    if (record.outcome === 'independent') independent += 1;
    else if (record.outcome === 'scaffolded') scaffolded += 1;
    else revealed += 1;
  }

  const masteryRate = total ? (independent + scaffolded) / total : 0;
  const pose: YumiPose = independent > 0 || masteryRate >= 0.6 ? 'proud' : 'wave';

  return { total, independent, scaffolded, revealed, masteryRate, pose };
}
