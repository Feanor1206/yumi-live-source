import { afterEach, describe, expect, it, vi } from 'vitest';
import { askYumi } from '@/features/assistant/actions';
import { findGuides } from '@/features/assistant/retrieval';
import { compoundDeck } from '@/features/play/compound-deck';
import { callReplies } from '@/features/play/scripted-call';
import { hotelClips } from '@/features/play/voice-clips';
import fixture from '@/mocks/sample-import.json';
import { filterGrammarPatterns, findGrammarPattern, grammarPatterns } from './grammar-guide';

function verifiedBislamaCorpus(): Set<string> {
  const texts = new Set<string>();
  for (const concept of fixture.concepts) {
    for (const expr of concept.expressions) {
      if (expr.lang === 'bi') {
        texts.add(expr.text);
        if ('accepted_variants' in expr && Array.isArray(expr.accepted_variants)) {
          for (const variant of expr.accepted_variants) texts.add(variant);
        }
      }
    }
  }
  for (const clip of Object.values(hotelClips)) {
    texts.add(clip.text);
  }
  for (const replies of Object.values(callReplies)) {
    for (const reply of replies) texts.add(reply.text);
  }
  for (const entry of compoundDeck) {
    texts.add(entry.word);
  }
  return texts;
}

describe('Grammar examples', () => {
  it('exposes all 8 required Bislama ↔ Vietnamese grammar patterns', () => {
    expect(grammarPatterns).toHaveLength(8);
    expect(grammarPatterns.map((pattern) => pattern.id)).toEqual([
      'blong',
      'long',
      'bae',
      'yumi-mifala',
      'predicate-i',
      'transitive-stap',
      'tumas-orthography',
      'compounds-head-modifier',
    ]);
  });

  it('uses only sentences from the fixtures, Peace Corps Lesson 9 and APiCS', () => {
    const corpus = verifiedBislamaCorpus();
    for (const pattern of grammarPatterns) {
      expect(pattern.examples.length).toBeGreaterThanOrEqual(2);
      for (const example of pattern.examples) {
        expect(corpus.has(example.bislama)).toBe(true);
        expect(example.meaning.vi.trim().length).toBeGreaterThan(0);
        expect(example.meaning.en.trim().length).toBeGreaterThan(0);
        if (example.audioUrl) {
          expect(example.audioUrl).toMatch(/^\/voice\/peace-corps-vu\/[a-z-]+\.mp3$/);
        }
      }
    }
  });

  it('includes a valid 1-tap micro-check, Vietnamese bridge, and citations for every pattern', () => {
    for (const pattern of grammarPatterns) {
      expect(pattern.vietnameseBridge.vi.trim().length).toBeGreaterThan(10);
      expect(pattern.vietnameseBridge.en.trim().length).toBeGreaterThan(10);
      expect(pattern.sources.length).toBeGreaterThanOrEqual(1);
      expect(pattern.practiceLinks.length).toBeGreaterThanOrEqual(1);

      const optionIds = pattern.check.options.map((option) => option.id);
      expect(new Set(optionIds).size).toBe(3);
      expect(optionIds).toContain(pattern.check.correctId);
    }
  });

  it('finds patterns by category and ID', () => {
    expect(filterGrammarPatterns('all')).toHaveLength(8);
    expect(filterGrammarPatterns('particles').map((p) => p.id)).toEqual(['blong', 'long', 'bae']);
    expect(filterGrammarPatterns('pronouns').map((p) => p.id)).toEqual([
      'yumi-mifala',
      'predicate-i',
      'transitive-stap',
    ]);
    expect(filterGrammarPatterns('compounds').map((p) => p.id)).toEqual([
      'tumas-orthography',
      'compounds-head-modifier',
    ]);
    expect(findGrammarPattern('blong')?.token).toBe('blong');
    expect(findGrammarPattern('unknown')).toBeUndefined();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('links questions about blong and yumi or mifala to the grammar guide', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ items: [] }));
    vi.stubGlobal('fetch', fetcher);
    vi.stubEnv('NEXT_PUBLIC_API_MOCK', 'false');
    vi.stubEnv('YUMI_RAG_MODEL_URL', '');
    vi.stubEnv('YUMI_RAG_MODEL', '');

    const blongReply = await askYumi('blong nghĩa là gì?', 'vi');
    expect(blongReply).toMatchObject({
      status: 'guide',
      mode: 'keyword',
      sources: [{ id: 'grammar-blong', href: '/grammar#blong' }],
    });

    const yumiReply = await askYumi('yumi khác mifala thế nào?', 'vi');
    expect(yumiReply).toMatchObject({
      status: 'guide',
      mode: 'keyword',
      sources: [{ id: 'grammar-yumi-mifala', href: '/grammar#yumi-mifala' }],
    });

    const sampleQueries: ReadonlyArray<[string, 'vi' | 'en', string]> = [
      ['giới từ long trong bislama', 'vi', 'grammar-long'],
      ['how to use bae', 'en', 'grammar-bae'],
      ['predicate marker i', 'en', 'grammar-predicate-i'],
      ['cách dùng stap', 'vi', 'grammar-transitive-stap'],
      ['tumas nghĩa là gì', 'vi', 'grammar-tumas-orthography'],
      ['trật tự từ ghép', 'vi', 'grammar-compounds'],
    ];
    for (const [question, locale, expectedId] of sampleQueries) {
      const hits = findGuides(question, locale);
      expect(hits[0]?.id).toBe(expectedId);
      expect(hits[0]?.href).toMatch(/^\/grammar/);
    }
  });
});
