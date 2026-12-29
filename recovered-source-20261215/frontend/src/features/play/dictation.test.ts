import { describe, expect, it } from 'vitest';
import type { Concept } from '@/features/study/hooks';
import {
  advanceDictationRound,
  buildDictationDeck,
  extractDictationTokens,
  gradeDictationAnswer,
  recordDictationReplay,
  revealDictationHint,
  setDictationMode,
  startDictationRound,
  submitDictationAnswer,
  summarizeDictationRound,
} from './dictation';
import { hotelClips } from './voice-clips';

const identityShuffle = <T,>(entries: readonly T[]): T[] => [...entries];

describe('Listening Dictation engine', () => {
  it('includes all seven hotel clips and published words with audio', () => {
    const liveWithAudio: Concept = {
      concept_id: '018f8888-0000-7000-8000-000000000001',
      kind: 'phrase',
      level: 1,
      pos: null,
      gloss_en: 'thank you very much',
      expressions: [
        {
          expression_id: '018f8888-0000-7000-8000-000000000002',
          lang: 'bi',
          text: 'tankyu tumas',
          is_primary: true,
          accepted_variants: ['tangkyu tumas'],
          tokens: null,
          audio: [{ audio_id: 'aud-1', url: '/media/content-audio/tankyu-tumas.mp3', duration_ms: 1100 }],
        },
        {
          expression_id: '018f8888-0000-7000-8000-000000000003',
          lang: 'vi',
          text: 'cảm ơn nhiều',
          is_primary: true,
          accepted_variants: [],
          tokens: null,
          audio: [],
        },
      ],
    };

    const liveWithoutAudio: Concept = {
      concept_id: '018f8888-0000-7000-8000-000000000004',
      kind: 'word',
      level: 1,
      pos: 'noun',
      gloss_en: 'water',
      expressions: [
        {
          expression_id: '018f8888-0000-7000-8000-000000000005',
          lang: 'bi',
          text: 'wota',
          is_primary: true,
          accepted_variants: [],
          tokens: null,
          audio: [],
        },
      ],
    };

    const deck = buildDictationDeck({
      concepts: [liveWithAudio, liveWithoutAudio],
      shuffleFn: identityShuffle,
    });

    // 7 Peace Corps clips + 1 published concept with audio (excludes audio-less concept).
    expect(deck).toHaveLength(8);
    const peaceCorpsTexts = Object.values(hotelClips).map((clip) => clip.text);
    for (const expectedText of peaceCorpsTexts) {
      const found = deck.find((item) => item.text === expectedText);
      expect(found).toBeDefined();
      expect(found?.audioUrl).toMatch(/^\/voice\/peace-corps-vu\/.+\.mp3$/);
      expect(found?.bankTokens).toHaveLength(found?.tokens.length ?? 0);
      expect(found?.wordCount).toBe(extractDictationTokens(expectedText).length);
      expect(found?.bankTokens).not.toEqual(found?.tokens);
    }

    const published = deck.find((item) => item.id === `published:${liveWithAudio.concept_id}`);
    expect(published).toMatchObject({
      text: 'tankyu tumas',
      audioUrl: '/media/content-audio/tankyu-tumas.mp3',
      accepted: ['tankyu tumas', 'tangkyu tumas'],
    });
  });

  it('grades transcriptions and counts replays and hints', () => {
    const deck = buildDictationDeck({ shuffleFn: identityShuffle });
    const rooms = deck.find((item) => item.id === 'peace-corps:rooms');
    expect(rooms).toBeDefined();

    expect(gradeDictationAnswer(rooms!, 'yes mifala i gat')).toMatchObject({
      passed: true,
      grade: { verdict: 'correct', code: null },
    });

    const typo = gradeDictationAnswer(rooms!, 'yes mifala i gatt');
    expect(typo).toMatchObject({
      passed: true,
      grade: { verdict: 'almost', code: 'TYPO' },
    });
    expect(typo.grade.diff.some((segment) => segment.kind === 'del')).toBe(true);

    expect(gradeDictationAnswer(rooms!, 'halo kokonat')).toMatchObject({
      passed: false,
      grade: { verdict: 'incorrect', code: 'WRONG_ANSWER' },
    });

    let round = startDictationRound(deck.slice(0, 2), 'type');
    round = recordDictationReplay(round, 1);
    round = recordDictationReplay(round, 0.75);
    round = revealDictationHint(round);
    expect(round.hintLevel).toBe(1);
    round = revealDictationHint(round);
    expect(round.hintLevel).toBe(2);
    round = revealDictationHint(round);
    expect(round.hintLevel).toBe(2);

    round = submitDictationAnswer(round, round.items[0]!.text);
    expect(round.lastEvaluation).toMatchObject({
      passed: true,
      replays: 2,
      slowReplays: 1,
      hintLevel: 2,
    });

    round = advanceDictationRound(round);
    expect(round.hintLevel).toBe(0);
    expect(round.replays).toBe(0);

    round = setDictationMode(round, 'bank');
    expect(round.mode).toBe('bank');
    round = submitDictationAnswer(round, round.items[1]!.tokens.join(' '));
    expect(round.lastEvaluation?.passed).toBe(true);

    round = advanceDictationRound(round);
    expect(round.completed).toBe(true);

    const summary = summarizeDictationRound(round);
    expect(summary).toMatchObject({
      total: 2,
      passed: 2,
      exact: 2,
      accuracy: 1,
      totalReplays: 2,
      slowReplays: 1,
      hintsUsed: 2,
    });
    expect(summary.attributions).toHaveLength(1);
    expect(summary.attributions[0]?.kind).toBe('peace_corps');
  });
});
