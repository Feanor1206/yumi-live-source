import { describe, expect, it } from 'vitest';
import { getStarterConcepts } from '@/features/content/samples';
import { compoundDeck } from './compound-deck';
import {
  advanceClozeRound,
  buildClozeDeck,
  gradeClozeAnswer,
  setClozeMode,
  startClozeRound,
  submitClozeAnswer,
  summarizeClozeRound,
} from './cloze';
import { callReplies } from './scripted-call';
import { hotelClips } from './voice-clips';

const identityShuffle = <T,>(entries: readonly T[]): T[] => [...entries];

describe('Contextual Cloze engine', () => {
  it('keeps the source and credit for each missing-word exercise', () => {
    const deck = buildClozeDeck({
      locale: 'vi',
      limit: 12,
      shuffleFn: identityShuffle,
    });
    expect(deck.length).toBeGreaterThanOrEqual(8);

    const verifiedSentences = new Set<string>([
      ...getStarterConcepts().flatMap((c) => c.expressions.filter((e) => e.lang === 'bi').map((e) => e.text)),
      ...Object.values(hotelClips).map((clip) => clip.text),
      ...Object.values(callReplies).flatMap((replies) => replies.map((r) => r.text)),
      ...compoundDeck.map((entry) => entry.word),
    ]);

    const corpusKinds = new Set<string>();
    for (const item of deck) {
      expect(`${item.before}${item.answer}${item.after}`).toBe(item.fullSentence);
      expect(verifiedSentences.has(item.fullSentence)).toBe(true);
      expect(item.choices).toHaveLength(4);
      expect(item.choices).toContain(item.answer);
      expect(new Set(item.choices).size).toBe(4);
      corpusKinds.add(item.attribution.kind);

      if (item.attribution.kind === 'apics') {
        expect(item.attribution.license).toBe('CC BY 4.0');
        expect(item.attribution.sourceUrl).toContain('https://apics-online.info/sentences/23-');
        expect(item.attribution.licenseUrl).toBe('https://creativecommons.org/licenses/by/4.0/');
      }
      if (item.attribution.kind === 'peace_corps') {
        expect(item.attribution.license).toBe('Public Domain');
        expect(item.attribution.sourceUrl).toContain('PeaceCorps');
      }
    }

    expect(corpusKinds).toEqual(new Set(['published', 'peace_corps', 'apics']));

    const drinkCloze = deck.find((item) => item.fullSentence === 'mi wantem dring wota');
    expect(drinkCloze).toMatchObject({
      before: 'mi wantem dring ',
      answer: 'wota',
      after: '',
      partGloss: 'nước',
    });
  });

  it('allows minor spelling errors only in typed answers', () => {
    const deck = buildClozeDeck({ locale: 'en', limit: 6, shuffleFn: identityShuffle });
    const drinkCloze = deck.find((item) => item.fullSentence === 'mi wantem dring wota')
      ?? buildClozeDeck({ locale: 'en', limit: 15, shuffleFn: identityShuffle })
        .find((item) => item.fullSentence === 'mi wantem dring wota');
    expect(drinkCloze).toBeDefined();

    // When typing, “wta” is one edit away from “wota” and counts as a typo.
    expect(gradeClozeAnswer(drinkCloze!, 'wta', 'type')).toMatchObject({
      passed: true,
      grade: { verdict: 'almost', code: 'TYPO' },
    });

    expect(gradeClozeAnswer(drinkCloze!, 'wta', 'choice')).toMatchObject({
      passed: false,
      grade: { verdict: 'incorrect', code: 'WRONG_ANSWER' },
    });

    let round = startClozeRound(deck.slice(0, 2), 'choice');
    round = submitClozeAnswer(round, round.items[0].answer);
    expect(round.lastEvaluation?.passed).toBe(true);
    round = advanceClozeRound(round);

    round = setClozeMode(round, 'type');
    round = submitClozeAnswer(round, round.items[1].answer);
    round = advanceClozeRound(round);

    expect(round.completed).toBe(true);
    const summary = summarizeClozeRound(round);
    expect(summary).toMatchObject({ total: 2, passed: 2, exact: 2, accuracy: 1 });
    expect(summary.attributions.length).toBeGreaterThanOrEqual(1);
  });
});
