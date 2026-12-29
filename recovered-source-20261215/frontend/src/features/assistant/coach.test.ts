import { describe, expect, it } from 'vitest';
import type { Mistake } from '@/features/mistakes/mistakes';
import type { WordStrength } from '@/features/study/mastery';
import {
  buildCoachPlan,
  isCoachQuery,
  mistakeStrategyKey,
  type CoachConcept,
  type ProgressSummary,
  type ReviewStats,
} from './coach';

const now = Date.UTC(2026, 11, 5, 12, 0, 0);
const day = 86_400_000;
const recentIso = new Date(now - 3_600_000).toISOString();

const concepts: CoachConcept[] = [
  {
    concept_id: 'c-wota',
    kind: 'word',
    level: 1,
    gloss_en: 'water',
    expressions: [
      { expression_id: 'e1', lang: 'bi', text: 'wota', is_primary: true, accepted_variants: [], audio: [{ audio_id: 'a1', url: '/media/content-audio/wota.mp3', duration_ms: 800 }] },
      { expression_id: 'e2', lang: 'vi', text: 'nước', is_primary: true, accepted_variants: [], audio: [] },
    ],
  },
  {
    concept_id: 'c-kakae',
    kind: 'word',
    level: 1,
    gloss_en: 'food; to eat',
    expressions: [
      { expression_id: 'e3', lang: 'bi', text: 'kakae', is_primary: true, accepted_variants: [], audio: [] },
      { expression_id: 'e4', lang: 'vi', text: 'đồ ăn', is_primary: true, accepted_variants: [], audio: [] },
    ],
  },
];

const asymmetricWords: WordStrength[] = [
  {
    concept_id: 'c-wota',
    last_review: recentIso,
    skills: [
      { skill: 'recognize', retrievability: 0.9, stability_days: 10, due: recentIso, reps: 4, lapses: 0 },
      { skill: 'produce', retrievability: 0.55, stability_days: 2, due: recentIso, reps: 3, lapses: 2 },
    ],
  },
  {
    concept_id: 'c-kakae',
    last_review: recentIso,
    skills: [
      { skill: 'recognize', retrievability: 0.85, stability_days: 9, due: recentIso, reps: 3, lapses: 0 },
      { skill: 'produce', retrievability: 0.6, stability_days: 3, due: recentIso, reps: 2, lapses: 1 },
    ],
  },
  {
    concept_id: 'c-unmatched-id',
    last_review: recentIso,
    skills: [
      { skill: 'recognize', retrievability: 0.95, stability_days: 10, due: recentIso, reps: 2, lapses: 0 },
      { skill: 'produce', retrievability: 0.65, stability_days: 3, due: recentIso, reps: 2, lapses: 1 },
    ],
  },
];

const mistakes: Mistake[] = [
  {
    sessionId: 's1',
    exerciseId: 'ex1',
    category: 'diacritics',
    type: 'translate_typing',
    verdict: 'almost',
    recordedAt: now - day,
    promptLang: 'bi',
    answerLang: 'vi',
    corrections: [{ cue: 'wota', answer: 'nước' }],
  },
  {
    sessionId: 's1',
    exerciseId: 'ex2',
    category: 'diacritics',
    type: 'translate_typing',
    verdict: 'almost',
    recordedAt: now - 2 * day,
    promptLang: 'bi',
    answerLang: 'vi',
    corrections: [{ cue: 'kakae', answer: 'đồ ăn' }],
  },
  {
    sessionId: 's1',
    exerciseId: 'ex3',
    category: 'spelling',
    type: 'translate_typing',
    verdict: 'almost',
    recordedAt: now - 10 * day, // older than 7 days -> ignored
    promptLang: 'vi',
    answerLang: 'bi',
    corrections: [{ cue: 'đứa trẻ', answer: 'pikinini' }],
  },
];

const statsDue: ReviewStats = {
  due_now: 4,
  due_today: 6,
  learned: 12,
  mature: 2,
  reviews_7d: 25,
  retention_7d: 0.84,
};

const summaryUnmet: ProgressSummary = {
  xp_total: 120,
  xp_today: 10,
  xp_week: 60,
  daily_goal_xp: 30,
  daily_goal_met: false,
  streak_current: 3,
  streak_longest: 5,
  streak_extended_today: true,
  today: '2026-12-05',
  timezone: 'Asia/Ho_Chi_Minh',
};

describe('Yumi personal study coach', () => {
  it('prioritizes due words, common mistakes and skill gaps in that order', () => {
    const plan = buildCoachPlan({
      signedIn: true,
      stats: statsDue,
      weakestWords: asymmetricWords,
      concepts,
      mistakes,
      summary: summaryUnmet,
      now,
    });

    expect(plan.audience).toBe('signed_in');
    expect(plan.pose).toBe('curious');
    expect(plan.recommendations.map((item) => item.kind)).toEqual([
      'due_rescue',
      'mistake_pattern',
      'skill_asymmetry',
    ]);
    expect(plan.recommendations[0]?.primaryAction.href).toBe('/review');
    expect(plan.recommendations[1]).toMatchObject({
      mistakeCategory: 'diacritics',
      mistakeStrategy: 'coachStrategyDiacritics',
      mistakeCount: 2,
      primaryAction: { href: '/review/mistakes' },
      secondaryAction: { href: '/play/shadowing' },
    });
    expect(plan.recommendations[2]).toMatchObject({
      kind: 'skill_asymmetry',
      asymmetryGapPp: 30,
      primaryAction: { href: '/assistant?mode=quiz' },
      secondaryAction: { href: '/play/recall?source=gap' },
    });

    expect(plan.weakWords.map((w) => w.conceptId)).toEqual(['c-wota', 'c-kakae']);
    expect(plan.weakWords[0]?.biAudioUrl).toBe('/media/content-audio/wota.mp3');
  });

  it('surfaces daily goal remaining when fewer than 3 higher priorities apply', () => {
    const plan = buildCoachPlan({
      signedIn: true,
      stats: { ...statsDue, due_now: 0, due_today: 0 },
      weakestWords: [],
      concepts: [],
      mistakes: [],
      summary: summaryUnmet,
      now,
    });

    expect(plan.recommendations).toHaveLength(1);
    expect(plan.recommendations[0]).toMatchObject({
      kind: 'daily_goal',
      remainingXp: 20,
      primaryAction: { href: '/learn' },
    });
    expect(plan.pose).toBe('wave');
  });

  it('celebrates with proud pose when daily goal is met and due_now is zero', () => {
    const plan = buildCoachPlan({
      signedIn: true,
      stats: { ...statsDue, due_now: 0, due_today: 0 },
      weakestWords: [],
      concepts: [],
      mistakes: [],
      summary: { ...summaryUnmet, xp_today: 30, daily_goal_met: true },
      now,
    });

    expect(plan.pose).toBe('proud');
    expect(plan.recommendations[0]?.kind).toBe('all_caught_up');
  });

  it('offers guests a quiz and a sign-up link without listing weak words', () => {
    const plan = buildCoachPlan({ signedIn: false, now });
    expect(plan.audience).toBe('guest');
    expect(plan.pose).toBe('wave');
    expect(plan.weakWords).toEqual([]);
    expect(plan.recommendations.length).toBeGreaterThanOrEqual(3);
    expect(plan.recommendations.some((rec) => rec.primaryAction.href === '/assistant?mode=quiz')).toBe(true);
    expect(plan.recommendations.some((rec) => rec.secondaryAction?.href === '/register')).toBe(true);
  });

  it('distinguishes study advice from questions about the guide', () => {
    expect(isCoachQuery('Hôm nay nên học gì?')).toBe(true);
    expect(isCoachQuery('Từ nào yếu nhất của mình?')).toBe(true);
    expect(isCoachQuery('What should I study today?')).toBe(true);
    expect(isCoachQuery('Show my weakest words')).toBe(true);

    expect(isCoachQuery('How do I review words that are due?')).toBe(false);
    expect(isCoachQuery('ôn từ đến hạn')).toBe(false);
    expect(isCoachQuery('Toi xem lai nhung cau da lam sai o dau?')).toBe(false);
    expect(isCoachQuery('“Halo” nghĩa là gì?')).toBe(false);

    expect(mistakeStrategyKey('wordOrder')).toBe('coachStrategyWordOrder');
    expect(mistakeStrategyKey('pronunciation')).toBe('coachStrategyPronunciation');
  });
});
