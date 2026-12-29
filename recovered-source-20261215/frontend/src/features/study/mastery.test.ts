import { describe, expect, it } from 'vitest';
import {
  classifyWordMastery,
  filterWordsByMastery,
  formatStabilityCompact,
  rankWordsForRecall,
  summarizeMastery,
  type WordStrength,
} from './mastery';

const now = Date.UTC(2026, 11, 5, 12, 0, 0);
const pastDue = new Date(now - 3_600_000).toISOString();
const futureDue = new Date(now + 86_400_000).toISOString();

function makeWord(
  conceptId: string,
  skills: WordStrength['skills'],
): WordStrength {
  return {
    concept_id: conceptId,
    last_review: pastDue,
    skills,
  };
}

describe('study mastery diagnostics', () => {
  const gapWord = makeWord('c-gap', [
    { skill: 'recognize', retrievability: 0.88, stability_days: 12, due: futureDue, reps: 4, lapses: 0 },
    { skill: 'produce', retrievability: 0.52, stability_days: 2.5, due: pastDue, reps: 3, lapses: 1 },
  ]);

  const leechWord = makeWord('c-leech', [
    { skill: 'recognize', retrievability: 0.62, stability_days: 2, due: pastDue, reps: 5, lapses: 2 },
    { skill: 'produce', retrievability: 0.45, stability_days: 1.2, due: pastDue, reps: 4, lapses: 3 },
  ]);

  const matureWord = makeWord('c-mature', [
    { skill: 'recognize', retrievability: 0.96, stability_days: 35, due: futureDue, reps: 8, lapses: 0 },
    { skill: 'produce', retrievability: 0.92, stability_days: 24, due: futureDue, reps: 7, lapses: 0 },
    { skill: 'listen', retrievability: 0.9, stability_days: 22, due: futureDue, reps: 6, lapses: 0 },
  ]);

  const balancedLearning = makeWord('c-learning', [
    { skill: 'recognize', retrievability: 0.72, stability_days: 5, due: futureDue, reps: 2, lapses: 0 },
    { skill: 'produce', retrievability: 0.68, stability_days: 4, due: futureDue, reps: 2, lapses: 0 },
  ]);

  it('detects receptive-productive gap, leeches, and mature stability (>= 21d)', () => {
    const gap = classifyWordMastery(gapWord, now);
    expect(gap.hasProductiveGap).toBe(true);
    expect(gap.productiveGap).toBeCloseTo(0.36, 4);
    expect(gap.isLeech).toBe(true); // produce reps >= 2 && stability < 3
    expect(gap.isMature).toBe(false);
    expect(gap.isDue).toBe(true);

    const leech = classifyWordMastery(leechWord, now);
    expect(leech.isLeech).toBe(true);
    expect(leech.totalLapses).toBe(5);
    expect(leech.maxLapses).toBe(3);
    expect(leech.hasProductiveGap).toBe(false); // recognize 0.62 < 0.70 and delta 0.17 < 0.20

    const mature = classifyWordMastery(matureWord, now);
    expect(mature.isMature).toBe(true);
    expect(mature.maturityTier).toBe('mature');
    expect(mature.isLeech).toBe(false);
    expect(mature.hasProductiveGap).toBe(false);
    expect(mature.isDue).toBe(false);

    const learning = classifyWordMastery(balancedLearning, now);
    expect(learning.hasProductiveGap).toBe(false);
    expect(learning.isLeech).toBe(false);
    expect(learning.isMature).toBe(false);
    expect(learning.maturityTier).toBe('learning');
  });

  it('summarizes cohort-level receptive-productive asymmetry and counts', () => {
    const summary = summarizeMastery([gapWord, leechWord, matureWord, balancedLearning], now);
    expect(summary.total).toBe(4);
    expect(summary.gapCount).toBe(1);
    expect(summary.leechCount).toBe(2);
    expect(summary.matureCount).toBe(1);
    expect(summary.dueCount).toBe(2);
    expect(summary.meanRecognize).toBeCloseTo((0.88 + 0.62 + 0.96 + 0.72) / 4, 4);
    expect(summary.meanProduce).toBeCloseTo((0.52 + 0.45 + 0.92 + 0.68) / 4, 4);
    expect(summary.asymmetryGap).toBeCloseTo(0.795 - 0.6425, 4);
    expect(summary.hasSkillAsymmetry).toBe(true); // 15.25pp >= 15pp
    expect(summary.weakestSkill).toBe('produce');
  });

  it('filters by mastery facet and ranks recall candidates by target priority', () => {
    const all = [matureWord, balancedLearning, gapWord, leechWord];
    const withMnemonic = new Set(['c-leech', 'c-mature']);

    expect(filterWordsByMastery(all, 'gap', withMnemonic, now).map((w) => w.concept_id)).toEqual(['c-gap']);
    expect(filterWordsByMastery(all, 'leech', withMnemonic, now).map((w) => w.concept_id)).toEqual(['c-gap', 'c-leech']);
    expect(filterWordsByMastery(all, 'mature', withMnemonic, now).map((w) => w.concept_id)).toEqual(['c-mature']);
    expect(filterWordsByMastery(all, 'mnemonic', withMnemonic, now).map((w) => w.concept_id)).toEqual(['c-mature', 'c-leech']);

    expect(rankWordsForRecall(all, 'gap', now)[0]?.concept_id).toBe('c-gap');
    expect(rankWordsForRecall(all, 'leech', now)[0]?.concept_id).toBe('c-leech');
    expect(rankWordsForRecall(all, 'default', now).at(-1)?.concept_id).toBe('c-mature');
  });

  it('abbreviates stability intervals', () => {
    expect(formatStabilityCompact(0)).toBe('0d');
    expect(formatStabilityCompact(0.4)).toBe('<1d');
    expect(formatStabilityCompact(3.2)).toBe('3d');
    expect(formatStabilityCompact(24)).toBe('24d');
    expect(formatStabilityCompact(90)).toBe('3mo');
  });

  it('never marks a leech or a word with an unconsolidated sibling skill as mature', () => {
    // A learner may still struggle to recognize “halo” after learning to produce it.
    const collapsedSibling = makeWord('c-collapsed-sibling', [
      { skill: 'recognize', retrievability: 0.96, stability_days: 1.8, due: pastDue, reps: 4, lapses: 1 },
      { skill: 'produce', retrievability: 0.91, stability_days: 24, due: futureDue, reps: 3, lapses: 0 },
    ]);
    const collapsedMastery = classifyWordMastery(collapsedSibling, now);
    expect(collapsedMastery.isLeech).toBe(true);
    expect(collapsedMastery.isMature).toBe(false);
    expect(collapsedMastery.maturityTier).toBe('learning');

    // Frequent lapses override a high stability score.
    const highLapseProduce = makeWord('c-high-lapse-produce', [
      { skill: 'recognize', retrievability: 0.9, stability_days: 22, due: futureDue, reps: 5, lapses: 0 },
      { skill: 'produce', retrievability: 0.85, stability_days: 24, due: futureDue, reps: 6, lapses: 2 },
    ]);
    const lapseMastery = classifyWordMastery(highLapseProduce, now);
    expect(lapseMastery.isLeech).toBe(true);
    expect(lapseMastery.isMature).toBe(false);

    const shallowSibling = makeWord('c-shallow-sibling', [
      { skill: 'recognize', retrievability: 0.88, stability_days: 2, due: futureDue, reps: 1, lapses: 0 },
      { skill: 'produce', retrievability: 0.91, stability_days: 24, due: futureDue, reps: 3, lapses: 0 },
    ]);
    const shallowMastery = classifyWordMastery(shallowSibling, now);
    expect(shallowMastery.isLeech).toBe(false);
    expect(shallowMastery.isMature).toBe(false);
    expect(shallowMastery.maturityTier).toBe('learning');

    const consolidatedMature = makeWord('c-consolidated-mature', [
      { skill: 'recognize', retrievability: 0.92, stability_days: 14, due: futureDue, reps: 4, lapses: 1 },
      { skill: 'produce', retrievability: 0.91, stability_days: 24, due: futureDue, reps: 3, lapses: 0 },
    ]);
    const consolidatedMastery = classifyWordMastery(consolidatedMature, now);
    expect(consolidatedMastery.isLeech).toBe(false);
    expect(consolidatedMastery.isMature).toBe(true);
    expect(consolidatedMastery.maturityTier).toBe('mature');
  });
});
