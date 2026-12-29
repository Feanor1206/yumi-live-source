import type { components as Content } from '@/api/generated/content';
import type { components as Progress } from '@/api/generated/progress';
import { weeklyMistakeRound, type Mistake, type MistakeCategory } from '@/features/mistakes/mistakes';
import {
  classifyWordMastery,
  summarizeMastery,
  WEAK_SKILL_THRESHOLD,
  type Skill,
  type WordStrength,
} from '@/features/study/mastery';
import { foldText } from './text';
import type { YumiPose } from './types';

export type ReviewStats = {
  due_now: number;
  due_today: number;
  learned: number;
  mature: number;
  reviews_7d: number;
  retention_7d: number | null;
};

export type ProgressSummary = Progress['schemas']['ProgressSummary'];
export type CoachConcept = Content['schemas']['BundleConcept'];

export type CoachConceptRef = {
  conceptId: string;
  bi: string;
  vi: string;
  en?: string;
  biAudioUrl?: string;
  viAudioUrl?: string;
  minRetrievability: number;
  recognizeRetrievability: number | null;
  produceRetrievability: number | null;
  hasProductiveGap: boolean;
  isLeech: boolean;
};

export type CoachActionKind =
  | 'review'
  | 'mistakes'
  | 'shadowing'
  | 'call'
  | 'quiz'
  | 'learn'
  | 'compounds'
  | 'dictionary'
  | 'recall'
  | 'cloze'
  | 'register';

export type CoachActionLink = {
  id: string;
  href: string;
  actionKind: CoachActionKind;
};

export type CoachPriorityKind =
  | 'due_rescue'
  | 'mistake_pattern'
  | 'skill_asymmetry'
  | 'weak_words'
  | 'daily_goal'
  | 'all_caught_up'
  | 'guest_starter';

export type MistakeStrategyKey =
  | 'coachStrategyDiacritics'
  | 'coachStrategyWordOrder'
  | 'coachStrategyWordChoice'
  | 'coachStrategySpelling'
  | 'coachStrategyPronunciation'
  | 'coachStrategyOther';

export type CoachRecommendation = {
  id: string;
  priority: 1 | 2 | 3 | 4;
  kind: CoachPriorityKind;
  dueNow?: number;
  dueToday?: number;
  mistakeCategory?: MistakeCategory;
  mistakeStrategy?: MistakeStrategyKey;
  mistakeCount?: number;
  mistakeSampleCount?: number;
  recognizeAvg?: number;
  produceAvg?: number;
  listenAvg?: number;
  asymmetryGapPp?: number;
  weakestSkill?: Skill;
  weakWords?: CoachConceptRef[];
  remainingXp?: number;
  dailyGoalXp?: number;
  xpToday?: number;
  streakCurrent?: number;
  primaryAction: CoachActionLink;
  secondaryAction?: CoachActionLink;
};

export type CoachMetrics = {
  dueNow: number;
  dueToday: number;
  learned: number;
  mature: number;
  retention7d: number | null;
  xpToday: number;
  dailyGoalXp: number;
  dailyGoalMet: boolean;
  streakCurrent: number;
  dominantMistakeCategory: MistakeCategory | null;
  dominantMistakeCount: number;
  meanRecognize: number | null;
  meanProduce: number | null;
  meanListen: number | null;
  asymmetryGapPp: number | null;
  leechCount: number;
};

export type CoachPlan = {
  audience: 'signed_in' | 'guest';
  pose: YumiPose;
  metrics: CoachMetrics;
  recommendations: CoachRecommendation[];
  weakWords: CoachConceptRef[];
};

export type CoachPlanInput = {
  signedIn: boolean;
  stats?: ReviewStats | null;
  weakestWords?: readonly WordStrength[];
  concepts?: readonly CoachConcept[];
  mistakes?: readonly Mistake[];
  summary?: ProgressSummary | null;
  now?: number;
};

const coachPhrases = [
  'hom nay nen hoc gi',
  'nen hoc gi',
  'hoc gi hom nay',
  'ke hoach hoc',
  'tu nao yeu nhat',
  'tu yeu nhat',
  'toi yeu gi',
  'minh yeu gi',
  'diem yeu',
  'goi y hoc',
  'lo trinh hom nay',
  'what should i study',
  'what to study',
  'study plan',
  'study today',
  'weakest words',
  'my weak words',
  'my weaknesses',
  'coach me',
  'what should i practice',
  'what should i review today',
] as const;

export function isCoachQuery(question: string): boolean {
  const folded = foldText(question);
  if (!folded) return false;
  return coachPhrases.some((phrase) => folded === phrase || ` ${folded} `.includes(` ${phrase} `));
}

export function mistakeStrategyKey(category: MistakeCategory): MistakeStrategyKey {
  switch (category) {
    case 'diacritics': return 'coachStrategyDiacritics';
    case 'wordOrder': return 'coachStrategyWordOrder';
    case 'wordChoice': return 'coachStrategyWordChoice';
    case 'spelling': return 'coachStrategySpelling';
    case 'pronunciation': return 'coachStrategyPronunciation';
    case 'other': return 'coachStrategyOther';
  }
}

function mistakeActionsFor(category: MistakeCategory): { primary: CoachActionLink; secondary: CoachActionLink } {
  switch (category) {
    case 'diacritics':
      return {
        primary: { id: 'mistakes', href: '/review/mistakes', actionKind: 'mistakes' },
        secondary: { id: 'shadowing', href: '/play/shadowing', actionKind: 'shadowing' },
      };
    case 'wordOrder':
    case 'spelling':
    case 'other':
      return {
        primary: { id: 'mistakes', href: '/review/mistakes', actionKind: 'mistakes' },
        secondary: { id: 'quiz', href: '/assistant?mode=quiz', actionKind: 'quiz' },
      };
    case 'wordChoice':
      return {
        primary: { id: 'quiz', href: '/assistant?mode=quiz', actionKind: 'quiz' },
        secondary: { id: 'mistakes', href: '/review/mistakes', actionKind: 'mistakes' },
      };
    case 'pronunciation':
      return {
        primary: { id: 'shadowing', href: '/play/shadowing', actionKind: 'shadowing' },
        secondary: { id: 'call', href: '/play/call', actionKind: 'call' },
      };
  }
}

function extractWeakConceptRefs(
  weakestWords: readonly WordStrength[],
  concepts: readonly CoachConcept[],
  now: number,
): CoachConceptRef[] {
  const conceptMap = new Map<string, CoachConcept>();
  for (const concept of concepts) {
    conceptMap.set(concept.concept_id, concept);
  }

  const refs: CoachConceptRef[] = [];
  const seen = new Set<string>();
  for (const word of weakestWords) {
    if (seen.has(word.concept_id)) continue;
    const concept = conceptMap.get(word.concept_id);
    if (!concept) continue;
    const biExpr = concept.expressions.find((item) => item.lang === 'bi' && item.is_primary);
    const viExpr = concept.expressions.find((item) => item.lang === 'vi' && item.is_primary);
    if (!biExpr?.text || !viExpr?.text) continue;
    seen.add(word.concept_id);

    const mastery = classifyWordMastery(word, now);
    refs.push({
      conceptId: concept.concept_id,
      bi: biExpr.text,
      vi: viExpr.text,
      ...(concept.gloss_en ? { en: concept.gloss_en } : {}),
      ...(biExpr.audio[0]?.url ? { biAudioUrl: biExpr.audio[0].url } : {}),
      ...(viExpr.audio[0]?.url ? { viAudioUrl: viExpr.audio[0].url } : {}),
      minRetrievability: mastery.minRetrievability,
      recognizeRetrievability: mastery.recognizeRetrievability,
      produceRetrievability: mastery.produceRetrievability,
      hasProductiveGap: mastery.hasProductiveGap,
      isLeech: mastery.isLeech,
    });
  }

  return refs
    .sort((left, right) => {
      const leftScore = left.minRetrievability - (left.hasProductiveGap ? 0.15 : 0) - (left.isLeech ? 0.1 : 0);
      const rightScore = right.minRetrievability - (right.hasProductiveGap ? 0.15 : 0) - (right.isLeech ? 0.1 : 0);
      return leftScore - rightScore;
    })
    .slice(0, 5);
}

function countCategoryInWeek(entries: readonly Mistake[], category: MistakeCategory, now: number): number {
  const cutoff = now - 7 * 86_400_000;
  let count = 0;
  for (const entry of entries) {
    if (entry.category === category && entry.recordedAt >= cutoff && entry.recordedAt <= now) {
      count += 1;
    }
  }
  return count;
}

function buildGuestPlan(): CoachPlan {
  return {
    audience: 'guest',
    pose: 'wave',
    metrics: {
      dueNow: 0,
      dueToday: 0,
      learned: 0,
      mature: 0,
      retention7d: null,
      xpToday: 0,
      dailyGoalXp: 0,
      dailyGoalMet: false,
      streakCurrent: 0,
      dominantMistakeCategory: null,
      dominantMistakeCount: 0,
      meanRecognize: null,
      meanProduce: null,
      meanListen: null,
      asymmetryGapPp: null,
      leechCount: 0,
    },
    weakWords: [],
    recommendations: [
      {
        id: 'guest-quiz',
        priority: 1,
        kind: 'guest_starter',
        primaryAction: { id: 'quiz', href: '/assistant?mode=quiz', actionKind: 'quiz' },
        secondaryAction: { id: 'recall', href: '/play/recall', actionKind: 'recall' },
      },
      {
        id: 'guest-compounds',
        priority: 2,
        kind: 'guest_starter',
        primaryAction: { id: 'compounds', href: '/play/compounds', actionKind: 'compounds' },
        secondaryAction: { id: 'dictionary', href: '/dictionary', actionKind: 'dictionary' },
      },
      {
        id: 'guest-register',
        priority: 3,
        kind: 'guest_starter',
        primaryAction: { id: 'shadowing', href: '/play/shadowing', actionKind: 'shadowing' },
        secondaryAction: { id: 'register', href: '/register', actionKind: 'register' },
      },
    ],
  };
}

export function buildCoachPlan(input: CoachPlanInput): CoachPlan {
  if (!input.signedIn) return buildGuestPlan();

  const now = input.now ?? Date.now();
  const stats = input.stats ?? null;
  const summary = input.summary ?? null;
  const weakestWords = input.weakestWords ?? [];
  const concepts = input.concepts ?? [];
  const mistakes = input.mistakes ?? [];

  const masterySummary = summarizeMastery(weakestWords, now);
  const weakWords = extractWeakConceptRefs(weakestWords, concepts, now);
  const weekly = weeklyMistakeRound([...mistakes], now);
  const dominantMistakeCount = weekly ? countCategoryInWeek(mistakes, weekly.category, now) : 0;
  const asymmetryGapPp = masterySummary.asymmetryGap !== null
    ? Math.round(masterySummary.asymmetryGap * 100)
    : null;

  const candidates: CoachRecommendation[] = [];

  if (stats && stats.due_now > 0) {
    candidates.push({
      id: 'due-rescue',
      priority: 1,
      kind: 'due_rescue',
      dueNow: stats.due_now,
      dueToday: stats.due_today,
      primaryAction: { id: 'review', href: '/review', actionKind: 'review' },
      ...(weakWords.length ? { secondaryAction: { id: 'quiz', href: '/assistant?mode=quiz', actionKind: 'quiz' } } : {}),
    });
  }

  // Suggest an exercise for the most common mistake this week.
  if (weekly) {
    const actions = mistakeActionsFor(weekly.category);
    candidates.push({
      id: `mistake-${weekly.category}`,
      priority: 2,
      kind: 'mistake_pattern',
      mistakeCategory: weekly.category,
      mistakeStrategy: mistakeStrategyKey(weekly.category),
      mistakeCount: dominantMistakeCount,
      mistakeSampleCount: weekly.cards.length,
      primaryAction: actions.primary,
      secondaryAction: actions.secondary,
    });
  }

  // Look for a gap of 15 percentage points or a skill score below 60%.
  if (masterySummary.hasSkillAsymmetry && asymmetryGapPp !== null) {
    candidates.push({
      id: 'skill-asymmetry',
      priority: 3,
      kind: 'skill_asymmetry',
      recognizeAvg: masterySummary.meanRecognize ?? undefined,
      produceAvg: masterySummary.meanProduce ?? undefined,
      listenAvg: masterySummary.meanListen ?? undefined,
      asymmetryGapPp,
      weakWords,
      primaryAction: { id: 'quiz', href: '/assistant?mode=quiz', actionKind: 'quiz' },
      secondaryAction: { id: 'recall-gap', href: '/play/recall?source=gap', actionKind: 'recall' },
    });
  } else if (
    masterySummary.weakestSkill
    && masterySummary.weakestSkillMean !== null
    && masterySummary.weakestSkillMean < WEAK_SKILL_THRESHOLD
    && weakWords.length > 0
  ) {
    candidates.push({
      id: 'weak-words',
      priority: 3,
      kind: 'weak_words',
      weakestSkill: masterySummary.weakestSkill,
      recognizeAvg: masterySummary.meanRecognize ?? undefined,
      produceAvg: masterySummary.meanProduce ?? undefined,
      listenAvg: masterySummary.meanListen ?? undefined,
      weakWords,
      primaryAction: { id: 'quiz', href: '/assistant?mode=quiz', actionKind: 'quiz' },
      secondaryAction: { id: 'review', href: '/review', actionKind: 'review' },
    });
  }

  if (summary && !summary.daily_goal_met) {
    const remainingXp = Math.max(1, summary.daily_goal_xp - summary.xp_today);
    candidates.push({
      id: 'daily-goal',
      priority: 4,
      kind: 'daily_goal',
      remainingXp,
      dailyGoalXp: summary.daily_goal_xp,
      xpToday: summary.xp_today,
      streakCurrent: summary.streak_current,
      primaryAction: { id: 'learn', href: '/learn', actionKind: 'learn' },
    });
  }

  const dueNow = stats?.due_now ?? 0;
  const dailyGoalMet = summary?.daily_goal_met ?? false;
  const recommendations = candidates.slice(0, 3);

  if (!recommendations.length) {
    if (dailyGoalMet && dueNow === 0) {
      recommendations.push({
        id: 'all-caught-up',
        priority: 4,
        kind: 'all_caught_up',
        xpToday: summary?.xp_today ?? 0,
        dailyGoalXp: summary?.daily_goal_xp ?? 0,
        streakCurrent: summary?.streak_current ?? 0,
        primaryAction: { id: 'recall', href: '/play/recall', actionKind: 'recall' },
        secondaryAction: { id: 'cloze', href: '/play/cloze', actionKind: 'cloze' },
      });
    } else {
      recommendations.push({
        id: 'starter-learn',
        priority: 1,
        kind: 'guest_starter',
        primaryAction: { id: 'learn', href: '/learn', actionKind: 'learn' },
        secondaryAction: { id: 'quiz', href: '/assistant?mode=quiz', actionKind: 'quiz' },
      });
    }
  }

  let pose: YumiPose = 'wave';
  if (dailyGoalMet && dueNow === 0) {
    pose = 'proud';
  } else if (recommendations.some(({ kind }) =>
    kind === 'due_rescue' || kind === 'mistake_pattern' || kind === 'skill_asymmetry'
  )) {
    pose = 'curious';
  }

  return {
    audience: 'signed_in',
    pose,
    metrics: {
      dueNow,
      dueToday: stats?.due_today ?? 0,
      learned: stats?.learned ?? 0,
      mature: stats?.mature ?? 0,
      retention7d: stats?.retention_7d ?? null,
      xpToday: summary?.xp_today ?? 0,
      dailyGoalXp: summary?.daily_goal_xp ?? 0,
      dailyGoalMet,
      streakCurrent: summary?.streak_current ?? 0,
      dominantMistakeCategory: weekly?.category ?? null,
      dominantMistakeCount,
      meanRecognize: masterySummary.meanRecognize,
      meanProduce: masterySummary.meanProduce,
      meanListen: masterySummary.meanListen,
      asymmetryGapPp,
      leechCount: masterySummary.leechCount,
    },
    recommendations,
    weakWords,
  };
}
