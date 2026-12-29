import { afterEach, describe, expect, it, vi } from 'vitest';
import { getStarterConcepts } from '@/features/content/samples';
import type { WordStrength } from '@/features/study/mastery';
import {
  advanceRecallSprint,
  buildRecallDeck,
  buildRecallHint,
  buildRecallSkeleton,
  buildRecallVowelPattern,
  readRecallBest,
  requestRecallHint,
  saveRecallBest,
  selectRecallChoice,
  startRecallSprint,
  submitRecallAnswer,
  summarizeRecallSprint,
} from './recall';

const identityShuffle = <T,>(entries: readonly T[]): T[] => [...entries];
const now = Date.UTC(2026, 11, 5, 12, 0, 0);
const pastIso = new Date(now - 3_600_000).toISOString();

describe('Bidirectional Active Recall Sprint', () => {
  it('keeps an explicitly saved round inside the notebook, including an empty notebook', () => {
    const source = 'saved' as const;
    const savedWords = [{ userId: 'guest', conceptId: 'my-halo', bi: 'halo', vi: 'xin chào', savedAt: 1 }];
    expect(buildRecallDeck({ source, savedWords: [] }).cards).toHaveLength(0);
    const deck = buildRecallDeck({ source, savedWords, roundSize: 10 });
    expect(deck.resolvedSource).toBe(source);
    expect(deck.cards.map((card) => card.conceptId)).toEqual(['my-halo']);
    expect(deck.usesApicsAttribution).toBe(false);
    const starterId = getStarterConcepts()[1].concept_id;
    expect(buildRecallDeck({ source, savedWords, filterConceptIds: [starterId] }).cards).toHaveLength(0);
    // Dictionary entries can be wrong choices, but only notebook questions count toward the score.
    expect(deck.cards[0].distractors.length).toBeGreaterThan(0);
  });

  it('builds grounded mixed-direction decks and prioritizes productive-gap words when requested', () => {
    const starters = getStarterConcepts();
    const gapConcept = starters[0];
    const strongConcept = starters[1];

    const weakestWords: WordStrength[] = [
      {
        concept_id: strongConcept.concept_id,
        last_review: pastIso,
        skills: [
          { skill: 'recognize', retrievability: 0.9, stability_days: 14, due: pastIso, reps: 4, lapses: 0 },
          { skill: 'produce', retrievability: 0.88, stability_days: 12, due: pastIso, reps: 4, lapses: 0 },
        ],
      },
      {
        concept_id: gapConcept.concept_id,
        last_review: pastIso,
        skills: [
          { skill: 'recognize', retrievability: 0.92, stability_days: 10, due: pastIso, reps: 4, lapses: 0 },
          { skill: 'produce', retrievability: 0.45, stability_days: 2, due: pastIso, reps: 3, lapses: 2 },
        ],
      },
    ];

    const gapDeck = buildRecallDeck({
      source: 'gap',
      direction: 'mixed',
      roundSize: 6,
      weakestWords,
      concepts: starters,
      now,
      shuffleFn: identityShuffle,
    });

    expect(gapDeck.resolvedSource).toBe('gap');
    expect(gapDeck.cards).toHaveLength(6);
    expect(gapDeck.cards[0]?.conceptId).toBe(gapConcept.concept_id);
    expect(gapDeck.cards[0]?.hasProductiveGap).toBe(true);
    expect(gapDeck.cards.map((c) => c.direction)).toEqual([
      'productive', 'receptive', 'productive', 'receptive', 'productive', 'receptive',
    ]);
  });

  it('integrates personal mnemonics into Tier-2 hints with deterministic fallback when absent', () => {
    const deck = buildRecallDeck({
      source: 'starter',
      direction: 'productive',
      roundSize: 4,
      shuffleFn: identityShuffle,
    });
    const card = deck.cards[0];

    expect(buildRecallHint(card, 1)).toEqual({
      tier: 1,
      kind: 'skeleton',
      masked: buildRecallSkeleton(card.answer),
    });

    const withMnemonic = buildRecallHint(card, 2, {
      keyword: 'hello island',
      imagery: 'Waving from a Port Vila pier',
    });
    expect(withMnemonic).toEqual({
      tier: 2,
      kind: 'mnemonic',
      mnemonicText: 'hello island — Waving from a Port Vila pier',
      keyword: 'hello island',
      imagery: 'Waving from a Port Vila pier',
    });

    const fallbackPattern = buildRecallHint(card, 2, null);
    expect(fallbackPattern).toEqual({
      tier: 2,
      kind: 'pattern',
      pattern: buildRecallVowelPattern(card.answer),
    });

    const tier3 = buildRecallHint(card, 3);
    expect(tier3.kind).toBe('choices');
    if (tier3.kind === 'choices') {
      expect(tier3.choices).toHaveLength(4);
      expect(tier3.choices).toContain(card.answer);
    }
  });

  it('repeats a confident miss after two cards and then four', () => {
    const deck = buildRecallDeck({
      source: 'starter',
      direction: 'productive',
      roundSize: 6,
      shuffleFn: identityShuffle,
    });
    let sprint = startRecallSprint(deck.cards);
    const firstCard = sprint.queue[0];

    // After a confident miss, wait two cards before trying again.
    sprint = submitRecallAnswer(sprint, 'completely wrong answer', 'sure');
    expect(sprint.lastFeedback).toMatchObject({
      isBreakthrough: true,
      requeued: true,
      requeueLag: 2,
    });
    expect(sprint.breakthroughConceptIds).toEqual([firstCard.conceptId]);
    expect(sprint.queue[3]).toMatchObject({
      conceptId: firstCard.conceptId,
      requeueCount: 1,
      isBreakthroughRetry: true,
    });

    sprint = advanceRecallSprint(sprint);
    sprint = submitRecallAnswer(sprint, sprint.queue[1].answer, 'sure');
    sprint = advanceRecallSprint(sprint);
    sprint = submitRecallAnswer(sprint, sprint.queue[2].answer, 'sure');
    sprint = advanceRecallSprint(sprint);

    // Using a hint schedules another attempt four cards later.
    expect(sprint.queue[3]?.isBreakthroughRetry).toBe(true);
    sprint = requestRecallHint(sprint);
    sprint = selectRecallChoice(sprint, firstCard.answer, 'guessing');
    expect(sprint.lastFeedback?.requeued).toBe(true);
    expect(sprint.lastFeedback?.requeueLag).toBe(4);
    expect(sprint.lastFeedback?.unassistedRecovery).toBe(false);

    sprint = advanceRecallSprint(sprint);
    while (!sprint.completed) {
      const current = sprint.queue[sprint.index];
      sprint = submitRecallAnswer(sprint, current.answer, 'sure');
      sprint = advanceRecallSprint(sprint);
    }

    const report = summarizeRecallSprint(sprint);
    expect(report.breakthroughsCaught).toBe(1);
    expect(report.unassistedRecoveries).toBe(1);
    expect(report.sureHits).toBeGreaterThanOrEqual(5);
    expect(report.breakthroughConceptIds).toEqual([firstCard.conceptId]);
  });

  it('finds starter and APiCS cards when retrying selected words', () => {
    const starters = getStarterConcepts();
    const learnedConcept = starters[0];
    const starterFiller = starters[3];
    const weakestWords: WordStrength[] = [{
      concept_id: learnedConcept.concept_id,
      last_review: pastIso,
      skills: [
        { skill: 'recognize', retrievability: 0.9, stability_days: 5, due: pastIso, reps: 2, lapses: 0 },
        { skill: 'produce', retrievability: 0.4, stability_days: 1, due: pastIso, reps: 2, lapses: 2 },
      ],
    }];

    // A short list of weak words can include a starter card. It must still be available on retry.
    const starterRetest = buildRecallDeck({
      source: 'weak',
      direction: 'productive',
      roundSize: 6,
      weakestWords,
      concepts: starters,
      filterConceptIds: [starterFiller.concept_id],
      now,
      shuffleFn: identityShuffle,
    });
    expect(starterRetest.cards).toHaveLength(1);
    expect(starterRetest.cards[0]?.conceptId).toBe(starterFiller.concept_id);

    // A guest retry should keep the APiCS credit with the card.
    const guest10 = buildRecallDeck({
      source: 'starter',
      direction: 'productive',
      roundSize: 16,
      shuffleFn: identityShuffle,
    });
    const apicsCard = guest10.cards.find((card) => card.conceptId.startsWith('apics:'));
    expect(apicsCard).toBeDefined();

    const apicsRetest = buildRecallDeck({
      source: 'starter',
      direction: 'productive',
      roundSize: 10,
      filterConceptIds: [apicsCard!.conceptId],
      shuffleFn: identityShuffle,
    });
    expect(apicsRetest.cards).toHaveLength(1);
    expect(apicsRetest.cards[0]?.conceptId).toBe(apicsCard!.conceptId);
    expect(apicsRetest.usesApicsAttribution).toBe(true);
  });

  it('counts unaided answers once regardless of confidence', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
    });

    const deck = buildRecallDeck({
      source: 'starter',
      direction: 'productive',
      roundSize: 4,
      shuffleFn: identityShuffle,
    });

    let shakySprint = startRecallSprint(deck.cards);
    while (!shakySprint.completed) {
      const card = shakySprint.queue[shakySprint.index];
      shakySprint = submitRecallAnswer(shakySprint, card.answer, 'shaky');
      shakySprint = advanceRecallSprint(shakySprint);
    }
    const shakyReport = summarizeRecallSprint(shakySprint);
    expect(shakyReport.sureHits).toBe(0);
    expect(shakyReport.longestUnassistedStreak).toBe(4);
    const saved = saveRecallBest('u-streak', 'starter', 'productive', shakyReport, now);
    expect(saved?.bestUnassistedStreak).toBe(4);
    expect(readRecallBest('u-streak', 'starter', 'productive')?.bestUnassistedStreak).toBe(4);

    let recoverySprint = startRecallSprint(deck.cards);
    recoverySprint = submitRecallAnswer(recoverySprint, 'wrong', 'sure');
    recoverySprint = advanceRecallSprint(recoverySprint);
    while (!recoverySprint.completed) {
      const card = recoverySprint.queue[recoverySprint.index];
      recoverySprint = submitRecallAnswer(recoverySprint, card.answer, 'sure');
      recoverySprint = advanceRecallSprint(recoverySprint);
    }
    const recoveryReport = summarizeRecallSprint(recoverySprint);
    expect(recoveryReport.sureHits).toBe(4);
    expect(recoveryReport.unassistedRecoveries).toBe(1);
    expect(recoveryReport.longestUnassistedStreak).toBe(4);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});
