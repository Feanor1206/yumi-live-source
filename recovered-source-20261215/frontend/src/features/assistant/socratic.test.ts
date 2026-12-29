import { describe, expect, it } from 'vitest';
import { getStarterConcepts } from '@/features/content/samples';
import { compoundDeck } from '@/features/play/compound-deck';
import {
  advanceSocraticItem,
  buildHint,
  buildMicroQuizDeck,
  evaluateSocraticAttempt,
  maskInitials,
  requestSocraticHint,
  selectSocraticChoice,
  startSocraticSession,
  submitSocraticAnswer,
  summarizeSocraticSession,
  type SocraticItem,
} from './socratic';

const identityShuffle = <T,>(entries: readonly T[]): T[] => [...entries];

describe('Yumi Socratic Retrieval Micro-Quiz', () => {
  it('builds a grounded 5-item starter deck, supports seeded items first, and builds APiCS compound decks', () => {
    const starterDeck = buildMicroQuizDeck({
      source: 'starter',
      learnerLang: 'vi',
      targetLang: 'bi',
      limit: 5,
      shuffleFn: identityShuffle,
    });
    expect(starterDeck).toHaveLength(5);
    const starterBiTexts = new Set(
      getStarterConcepts().flatMap((c) => c.expressions.filter((e) => e.lang === 'bi').map((e) => e.text)),
    );
    for (const item of starterDeck) {
      expect(starterBiTexts.has(item.answer)).toBe(true);
      expect(item.distractors).toHaveLength(2);
      expect(item.distractors).not.toContain(item.answer);
    }

    const seededDeck = buildMicroQuizDeck({
      source: 'starter',
      learnerLang: 'vi',
      targetLang: 'bi',
      seed: {
        kind: 'dictionary',
        match: {
          id: 'c-seed',
          bi: 'pikinini',
          vi: 'đứa trẻ',
          biAudioUrl: '/media/content-audio/pikinini.mp3',
        },
      },
      limit: 5,
      shuffleFn: identityShuffle,
    });
    expect(seededDeck[0]).toMatchObject({
      answer: 'pikinini',
      prompt: 'đứa trẻ',
      audioUrl: '/media/content-audio/pikinini.mp3',
    });

    const compoundQuiz = buildMicroQuizDeck({
      source: 'compounds',
      locale: 'vi',
      limit: 5,
      shuffleFn: identityShuffle,
    });
    expect(compoundQuiz).toHaveLength(5);
    const compoundWords = new Set(compoundDeck.map((c) => c.word));
    for (const item of compoundQuiz) {
      expect(compoundWords.has(item.answer)).toBe(true);
      expect(item.morphemeParts?.length).toBeGreaterThanOrEqual(2);
      expect(item.sourceUrl).toContain('https://apics-online.info/sentences/23-');
    }
  });

  it('classifies exact orthography variants, vi_diacritics, word_order, and bi_near_typo without spoiling', () => {
    const biItem: SocraticItem = {
      id: 'bi-1',
      source: 'starter',
      prompt: 'cảm ơn nhiều',
      promptLang: 'vi',
      answer: 'tankyu tumas',
      answerLang: 'bi',
      accepted: ['tankyu tumas', 'tangkyu tumas'],
      distractors: ['halo', 'wota'],
    };
    const viItem: SocraticItem = {
      id: 'vi-1',
      source: 'starter',
      prompt: 'halo',
      promptLang: 'bi',
      answer: 'xin chào',
      answerLang: 'vi',
      accepted: ['xin chào', 'chào'],
      distractors: ['nước', 'đồ ăn'],
    };

    expect(evaluateSocraticAttempt(biItem, 'Tangkyu tumas!')).toMatchObject({
      passed: true,
      errorKind: 'exact',
      pose: 'proud',
    });

    expect(evaluateSocraticAttempt(biItem, 'tankyu tmas')).toMatchObject({
      passed: false,
      errorKind: 'bi_near_typo',
      selfRepairPrompt: true,
      pose: 'curious',
    });

    expect(evaluateSocraticAttempt(biItem, 'tumas tankyu')).toMatchObject({
      passed: false,
      errorKind: 'word_order',
      selfRepairPrompt: true,
    });
    expect(evaluateSocraticAttempt(viItem, 'chao xin')).toMatchObject({
      passed: false,
      errorKind: 'word_order',
      selfRepairPrompt: true,
    });

    expect(evaluateSocraticAttempt(viItem, 'xin chao')).toMatchObject({
      passed: false,
      errorKind: 'vi_diacritics',
      selfRepairPrompt: true,
    });

    expect(evaluateSocraticAttempt(biItem, 'pikinini')).toMatchObject({
      passed: false,
      errorKind: 'wrong',
      selfRepairPrompt: false,
    });
  });

  it('steps deterministically through the 4-level graduated hint ladder and tallies mastery outcomes', () => {
    const compoundQuiz = buildMicroQuizDeck({
      source: 'compounds',
      locale: 'vi',
      limit: 3,
      shuffleFn: identityShuffle,
    });
    const solwota = compoundQuiz[0];
    expect(solwota?.answer).toBe('solwota');

    expect(buildHint(solwota, 0)).toEqual({ level: 0, kind: 'unassisted' });
    expect(buildHint(solwota, 1)).toMatchObject({
      level: 1,
      kind: 'morpheme',
      partMeanings: ['muối', 'nước'],
      wordCount: 1,
      letterCounts: [7],
    });
    expect(maskInitials('tankyu tumas')).toBe('t _ _ _ _ _   t _ _ _ _');
    expect(buildHint(solwota, 2)).toMatchObject({
      level: 2,
      kind: 'masked',
      masked: 's _ _ _ _ _ _',
    });
    const level3 = buildHint(solwota, 3);
    expect(level3.kind).toBe('choices');
    if (level3.kind === 'choices') {
      expect(level3.choices).toHaveLength(3);
      expect(level3.choices).toContain('solwota');
    }
    expect(buildHint(solwota, 4)).toMatchObject({
      level: 4,
      kind: 'reveal',
      answer: 'solwota',
      sourceLabel: 'APiCS 23-6',
    });

    // Compare scoring for an unaided answer, a hint and a full reveal.
    let session = startSocraticSession(compoundQuiz);
    session = submitSocraticAnswer(session, 'solwota');
    expect(session.resolved).toBe(true);
    session = advanceSocraticItem(session);

    session = requestSocraticHint(session); // L1
    session = requestSocraticHint(session); // L2
    session = requestSocraticHint(session); // L3
    expect(session.hintLevel).toBe(3);
    session = selectSocraticChoice(session, compoundQuiz[1].answer);
    expect(session.resolved).toBe(true);
    session = advanceSocraticItem(session);

    session = requestSocraticHint(session); // L1
    session = requestSocraticHint(session); // L2
    session = requestSocraticHint(session); // L3
    session = requestSocraticHint(session); // L4 reveal
    expect(session.resolved).toBe(true);
    session = advanceSocraticItem(session);

    expect(session.completed).toBe(true);
    const report = summarizeSocraticSession(session);
    expect(report).toMatchObject({
      total: 3,
      independent: 1,
      scaffolded: 1,
      revealed: 1,
    });
    expect(report.masteryRate).toBeCloseTo(2 / 3, 4);
  });
});
