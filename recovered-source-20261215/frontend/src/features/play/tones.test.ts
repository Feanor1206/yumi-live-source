// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  advanceToneRound,
  buildToneQuizRound,
  CONFUSABLE_TONE_PAIRS,
  createEmptyToneStats,
  pairConfusionCount,
  readToneStats,
  recordToneAttempt,
  recordToneSessionCompleted,
  submitToneAnswer,
  summarizeToneRound,
  TONE_IDS,
  toneStatsStorageKey,
  VIETNAMESE_TONES,
  writeToneStats,
} from './tones';

function makeSeededRandom(seed = 42): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  localStorage.clear();
});

describe('Vietnamese 6-tone trainer engine', () => {
  it('pairs each of the six DHN recordings with pitch and voice cues', () => {
    expect(VIETNAMESE_TONES).toHaveLength(6);
    expect(VIETNAMESE_TONES.map((tone) => tone.id)).toEqual([...TONE_IDS]);
    expect(VIETNAMESE_TONES.map((tone) => tone.diacriticMark)).toEqual(['a', 'à', 'á', 'ả', 'ã', 'ạ']);
    for (const tone of VIETNAMESE_TONES) {
      expect(tone.url).toBe(`/voice/dhn-tones/${tone.id}.mp3`);
      expect(tone.sourceUrl).toContain(`Vi_${tone.id}_tone.ogg`);
      expect(tone.contourPath.length).toBeGreaterThan(10);
    }

    const nga = VIETNAMESE_TONES.find((t) => t.id === 'nga');
    const nang = VIETNAMESE_TONES.find((t) => t.id === 'nang');
    const huyen = VIETNAMESE_TONES.find((t) => t.id === 'huyen');
    expect(nga?.phonation).toBe('creaky');
    expect(nga?.glottalMark?.kind).toBe('break');
    expect(nang?.phonation).toBe('glottal_stop');
    expect(nang?.glottalMark?.kind).toBe('stop');
    expect(huyen?.phonation).toBe('breathy');
    expect(huyen?.breathyBandPath).toBeTruthy();
  });

  it('persists and sanitizes the 6x6 confusion matrix in localStorage', () => {
    let stats = createEmptyToneStats(new Date('2026-12-05T00:00:00Z'));
    stats = recordToneAttempt(stats, 'hoi', 'nga');
    stats = recordToneAttempt(stats, 'hoi', 'nga');
    stats = recordToneAttempt(stats, 'hoi', 'hoi');
    stats = recordToneSessionCompleted(stats);

    writeToneStats(stats, 'user-1');
    const loaded = readToneStats('user-1');
    expect(loaded.totalAttempts).toBe(3);
    expect(loaded.totalCorrect).toBe(1);
    expect(loaded.sessionsCompleted).toBe(1);
    expect(loaded.matrix.hoi.nga).toBe(2);
    expect(loaded.matrix.hoi.hoi).toBe(1);
    expect(pairConfusionCount(loaded.matrix, 'hoi', 'nga')).toBe(2);

    localStorage.setItem(toneStatsStorageKey('user-1'), '{not-json');
    expect(readToneStats('user-1').totalAttempts).toBe(0);
  });

  it('builds adaptive 2AFC confusable-pair rounds and full 6-tone rounds', () => {
    // Repeated confusion between huyền and nặng should make this pair more likely.
    let stats = createEmptyToneStats();
    for (let i = 0; i < 12; i += 1) {
      stats = recordToneAttempt(stats, 'huyen', 'nang');
    }

    const pairRound = buildToneQuizRound({
      mode: 'pairs',
      length: 12,
      stats,
      random: makeSeededRandom(7),
    });
    expect(pairRound.items).toHaveLength(12);
    for (const item of pairRound.items) {
      expect(item.options).toHaveLength(2);
      expect(item.options).toContain(item.target);
    }

    const huyenNangCount = pairRound.items.filter(
      (item) => item.options.includes('huyen') && item.options.includes('nang'),
    ).length;
    expect(huyenNangCount).toBeGreaterThanOrEqual(5);

    expect(CONFUSABLE_TONE_PAIRS).toEqual([
      ['hoi', 'nga'],
      ['huyen', 'nang'],
      ['sac', 'ngang'],
      ['hoi', 'nang'],
    ]);

    const allRound = buildToneQuizRound({
      mode: 'all',
      length: 8,
      random: makeSeededRandom(11),
    });
    expect(allRound.items).toHaveLength(8);
    expect(new Set(allRound.items.map((item) => item.target)).size).toBe(6);
    expect(allRound.items[0]?.options).toEqual([...TONE_IDS]);
  });

  it('summarizes the tone pairs the learner mixed up', () => {
    let round = buildToneQuizRound({
      mode: 'pairs',
      length: 2,
      random: makeSeededRandom(99),
    });
    const first = round.items[0]!;
    const second = round.items[1]!;
    const wrongOption = second.options.find((opt) => opt !== second.target)!;

    round = submitToneAnswer(round, first.target);
    expect(round.lastEvaluation?.correct).toBe(true);
    round = advanceToneRound(round);

    round = submitToneAnswer(round, wrongOption);
    expect(round.lastEvaluation?.correct).toBe(false);
    round = advanceToneRound(round);

    expect(round.completed).toBe(true);
    const summary = summarizeToneRound(round);
    expect(summary).toMatchObject({
      total: 2,
      correct: 1,
      accuracy: 0.5,
      missedPairs: [{ target: second.target, selected: wrongOption, count: 1 }],
    });
  });
});
