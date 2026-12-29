import { describe, expect, it } from 'vitest';
import { getStarterConcepts } from '@/features/content/samples';
import {
  advanceBuilderRound,
  assembleBuilderAnswer,
  buildBuilderDeck,
  clearBuilderTiles,
  detectGrammarPattern,
  removeBuilderTile,
  scrambleTiles,
  selectBuilderTile,
  startBuilderRound,
  submitBuilderAnswer,
  summarizeBuilderRound,
  tokenizeSentence,
  undoBuilderTile,
} from './builder';
import { compoundDeck } from './compound-deck';
import { callReplies } from './scripted-call';
import { hotelClips } from './voice-clips';

const identityShuffle = <T,>(entries: readonly T[]): T[] => [...entries];

describe('Sentence Builder / Word-Order Scramble engine', () => {
  it('uses complete sentences from the bundled texts', () => {
    const deck = buildBuilderDeck({
      locale: 'vi',
      limit: 30,
      shuffleFn: identityShuffle,
    });

    const verifiedSentences = new Set<string>([
      ...getStarterConcepts().flatMap((c) => c.expressions.filter((e) => e.lang === 'bi').map((e) => e.text)),
      ...Object.values(hotelClips).map((clip) => clip.text),
      ...Object.values(callReplies).flatMap((replies) => replies.map((r) => r.text)),
      ...compoundDeck.map((entry) => entry.word),
    ]);

    expect(deck.length).toBeGreaterThanOrEqual(20);

    const corpusKinds = new Set<string>();
    for (const item of deck) {
      expect(verifiedSentences.has(item.fullSentence)).toBe(true);
      expect(item.tokens.length).toBeGreaterThanOrEqual(2);
      expect(item.tiles).toHaveLength(item.tokens.length);

      const uniqueTokens = new Set(item.tokens.map((token) => token.toLowerCase()));
      if (uniqueTokens.size > 1) {
        const sameOrder = item.tiles.every((tile, idx) => tile.text.toLowerCase() === item.tokens[idx].toLowerCase());
        expect(sameOrder).toBe(false);
      }

      expect([...item.tiles.map((t) => t.text)].sort()).toEqual([...item.tokens].sort());
      corpusKinds.add(item.attribution.kind);
    }

    expect(corpusKinds).toEqual(new Set(['published', 'peace_corps', 'apics']));

    const sentences = new Set(deck.map((item) => item.fullSentence));
    expect(sentences.has('yu stap olsem wanem?')).toBe(true);
    expect(sentences.has('nem blong mi Hoang')).toBe(true);
    expect(sentences.has('mi wantem dring wota')).toBe(true);
    expect(sentences.has('mi wantem kakae')).toBe(true);
    expect(sentences.has('tankyu tumas')).toBe(true);
    expect(sentences.has('gud moning')).toBe(true);
    expect(sentences.has('lukim yu')).toBe(true);
    expect(sentences.has('haos kapa')).toBe(true);
    expect(sentences.has('bun kokonas')).toBe(true);
    expect(sentences.has('pijin blong solwota')).toBe(true);
  });

  it('preserves proper nouns while stripping punctuation and detects matching grammar patterns', () => {
    expect(tokenizeSentence('Halo, Kokonat Pams. Mi save helpem yu?')).toEqual([
      'halo',
      'Kokonat',
      'Pams',
      'mi',
      'save',
      'helpem',
      'yu',
    ]);
    expect(tokenizeSentence('nem blong mi Hoang')).toEqual(['nem', 'blong', 'mi', 'Hoang']);

    expect(detectGrammarPattern(['nem', 'blong', 'mi', 'Hoang'], 'published').tag).toBe('blong');
    expect(detectGrammarPattern(['bae', 'yu', 'stap', 'hamas', 'naet'], 'peace_corps').tag).toBe('bae');
    expect(detectGrammarPattern(['emi', '2000', 'vatu', 'long', 'wan', 'naet'], 'peace_corps').tag).toBe('long');
    expect(detectGrammarPattern(['yes', 'mifala', 'i', 'gat'], 'peace_corps').tag).toBe('predicate-i');
    expect(detectGrammarPattern(['haos', 'kapa'], 'apics').tag).toBe('compounds');
    expect(detectGrammarPattern(['pijin', 'blong', 'solwota'], 'apics').tag).toBe('blong');
    expect(detectGrammarPattern(['tankyu', 'tumas'], 'published').tag).toBe('tumas');
  });

  it('changes the tile order when at least two words differ', () => {
    const tiles = scrambleTiles(['gud', 'moning'], 'seed-test');
    expect(tiles.map((t) => t.text)).toEqual(['moning', 'gud']);
  });

  it('detects swapped tiles and supports undo', () => {
    const deck = buildBuilderDeck({ locale: 'en', limit: 24, shuffleFn: identityShuffle });
    const nemItem = deck.find((item) => item.fullSentence === 'nem blong mi Hoang');
    const waterItem = deck.find((item) => item.fullSentence === 'mi wantem dring wota');
    expect(nemItem).toBeDefined();
    expect(waterItem).toBeDefined();

    let round = startBuilderRound([nemItem!, waterItem!]);

    const findId = (item: typeof nemItem, text: string) => item!.tiles.find((tile) => tile.text === text)!.id;
    round = selectBuilderTile(round, findId(nemItem, 'mi'));
    round = selectBuilderTile(round, findId(nemItem, 'blong'));
    round = undoBuilderTile(round);
    expect(round.selectedTileIds).toHaveLength(1);
    round = clearBuilderTiles(round);
    expect(round.selectedTileIds).toHaveLength(0);

    for (const word of ['mi', 'blong', 'nem', 'Hoang']) {
      round = selectBuilderTile(round, findId(nemItem, word));
    }
    expect(assembleBuilderAnswer(nemItem!, round.selectedTileIds)).toBe('mi blong nem Hoang');

    round = submitBuilderAnswer(round);
    expect(round.lastEvaluation).not.toBeNull();
    expect(round.lastEvaluation?.passed).toBe(false);
    expect(round.lastEvaluation?.isWordOrderSwap).toBe(true);
    expect(round.lastEvaluation?.grade.verdict).toBe('incorrect');

    round = advanceBuilderRound(round);
    expect(round.index).toBe(1);
    expect(round.selectedTileIds).toEqual([]);

    const wotaId = findId(waterItem, 'wota');
    round = selectBuilderTile(round, wotaId);
    round = removeBuilderTile(round, wotaId);
    expect(round.selectedTileIds).toEqual([]);

    for (const word of ['mi', 'wantem', 'dring', 'wota']) {
      round = selectBuilderTile(round, findId(waterItem, word));
    }
    round = submitBuilderAnswer(round);
    expect(round.lastEvaluation?.passed).toBe(true);
    expect(round.lastEvaluation?.isWordOrderSwap).toBe(false);

    round = advanceBuilderRound(round);
    expect(round.completed).toBe(true);

    const summary = summarizeBuilderRound(round);
    expect(summary).toMatchObject({
      total: 2,
      correct: 1,
      wordOrderSwaps: 1,
      accuracy: 0.5,
    });
  });

  it('accepts the original word order and flags reversed sentences', () => {
    const deck = buildBuilderDeck({ locale: 'vi', limit: 40, shuffleFn: identityShuffle });
    expect(deck.length).toBeGreaterThanOrEqual(20);

    for (const item of deck) {
      let exactRound = startBuilderRound([item]);
      const usedIds = new Set<string>();
      for (const token of item.tokens) {
        const matchingTile = item.tiles.find((tile) => tile.text === token && !usedIds.has(tile.id));
        expect(matchingTile).toBeDefined();
        usedIds.add(matchingTile!.id);
        exactRound = selectBuilderTile(exactRound, matchingTile!.id);
      }
      exactRound = submitBuilderAnswer(exactRound);
      expect(exactRound.lastEvaluation?.passed).toBe(true);
      expect(exactRound.lastEvaluation?.isWordOrderSwap).toBe(false);

      const reversedTokens = [...item.tokens].reverse();
      const isDifferent = reversedTokens.some((tok, idx) => tok.toLowerCase() !== item.tokens[idx].toLowerCase());
      if (isDifferent) {
        let swapRound = startBuilderRound([item]);
        const swapUsed = new Set<string>();
        for (const token of reversedTokens) {
          const matchingTile = item.tiles.find((tile) => tile.text === token && !swapUsed.has(tile.id));
          swapUsed.add(matchingTile!.id);
          swapRound = selectBuilderTile(swapRound, matchingTile!.id);
        }
        swapRound = submitBuilderAnswer(swapRound);
        expect(swapRound.lastEvaluation?.passed).toBe(false);
        expect(swapRound.lastEvaluation?.isWordOrderSwap).toBe(true);
      }
    }
  });
});
