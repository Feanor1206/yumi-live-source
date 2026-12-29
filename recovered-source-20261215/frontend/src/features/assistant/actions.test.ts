import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { askYumi } from './actions';

const endpoint = 'https://model.example.test/chat/completions';
const fetcher = vi.fn<typeof fetch>();
const halo = {
  concept_id: 'greeting',
  kind: 'word', level: 1,
  expressions: [
    { expression_id: 'bi', lang: 'bi', text: 'halo', is_primary: true, accepted_variants: [], audio: [] },
    { expression_id: 'vi', lang: 'vi', text: 'xin chào', is_primary: true, accepted_variants: [], audio: [] },
  ],
};

function enableModel() {
  vi.stubEnv('YUMI_RAG_MODEL_URL', endpoint);
  vi.stubEnv('YUMI_RAG_MODEL', 'test-model');
}

beforeEach(() => {
  fetcher.mockReset();
  vi.stubGlobal('fetch', fetcher);
  vi.stubEnv('NEXT_PUBLIC_API_MOCK', 'false');
  vi.stubEnv('YUMI_RAG_MODEL_URL', '');
  vi.stubEnv('YUMI_RAG_MODEL', '');
  vi.stubEnv('YUMI_RAG_API_KEY', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('Ask Yumi', () => {
  it('answers a question without accents using the most relevant guide and no model', async () => {
    await expect(askYumi('Toi xem lai nhung cau da lam sai o dau?', 'vi')).resolves.toMatchObject({
      status: 'guide', mode: 'keyword', sources: [{ id: 'mistakes', href: '/review/mistakes' }],
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('looks up a quoted word in the published dictionary and preserves the original expressions', async () => {
    enableModel();
    fetcher.mockResolvedValueOnce(Response.json({ items: [halo] }));
    await expect(askYumi('“Halo” nghĩa là gì?', 'vi')).resolves.toMatchObject({
      status: 'dictionary', mode: 'keyword', matches: [{ bi: 'halo', vi: 'xin chào' }],
    });
    const [request] = fetcher.mock.calls[0];
    const url = new URL(request instanceof Request ? request.url : request);
    expect(url.pathname).toBe('/v1/dictionary');
    expect(url.searchParams.get('q')).toBe('Halo');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('does not treat a fuzzy or unrelated dictionary result as a translation', async () => {
    enableModel();
    fetcher.mockResolvedValueOnce(Response.json({ items: [halo] }));
    await expect(askYumi('Dịch “mặt trăng”', 'vi')).resolves.toEqual({ status: 'no-match' });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('extracts a word from a natural lookup request without accents', async () => {
    fetcher.mockResolvedValueOnce(Response.json({ items: [halo] }));
    await expect(askYumi('Minh muon tra tu xin chao', 'vi')).resolves.toMatchObject({
      status: 'dictionary', matches: [{ bi: 'halo', vi: 'xin chào' }],
    });
    const [request] = fetcher.mock.calls[0];
    expect(new URL(request instanceof Request ? request.url : request).searchParams.get('q')).toBe('xin chao');
  });

  it('keeps guide links when the model summarizes an answer', async () => {
    enableModel();
    vi.stubEnv('YUMI_RAG_API_KEY', 'local-test-key');
    fetcher.mockResolvedValueOnce(Response.json({
      choices: [{ message: { content: JSON.stringify({
        answer: 'Open Review on your learning path to practice words that are due.', source_ids: ['review'],
      }) } }],
    }));
    await expect(askYumi('How do I review words that are due?', 'en')).resolves.toMatchObject({
      status: 'guide', mode: 'model', sources: [{ id: 'review', href: '/review' }],
    });
    const [url, init] = fetcher.mock.calls[0];
    expect(String(url)).toBe(endpoint);
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer local-test-key');
    expect(String(init?.body)).toContain('"model":"test-model"');
    expect(String(init?.body)).not.toContain('local-test-key');
  });

  it.each([
    { status: 503 },
    { content: 'Not JSON' },
    { content: '{"answer":"Use an unrelated feature.","source_ids":["invented-source"]}' },
    { content: '{"answer":"Open https://example.test/fake-guide","source_ids":["review"]}' },
  ])('returns the same keyword answer when the model fails or provides an unknown source', async (failure) => {
    const baseline = await askYumi('ôn từ đến hạn', 'vi');
    enableModel();
    fetcher.mockResolvedValueOnce('status' in failure
      ? new Response(null, { status: failure.status })
      : Response.json({ choices: [{ message: { content: failure.content } }] }));
    await expect(askYumi('ôn từ đến hạn', 'vi')).resolves.toEqual(baseline);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('handles an unavailable dictionary without guessing a translation', async () => {
    fetcher.mockRejectedValueOnce(new Error('content unavailable'));
    await expect(askYumi('Dịch “halo”', 'vi')).resolves.toEqual({ status: 'unavailable' });
  });

  it('rejects invalid requests and does not send unrelated questions to the model', async () => {
    enableModel();
    await expect(askYumi('a'.repeat(500), 'vi')).resolves.toEqual({ status: 'invalid' });
    await expect(askYumi('ôn tập', 'invalid')).resolves.toEqual({ status: 'invalid' });
    await expect(askYumi('Can you tell me who is likely to win a basketball championship this year?', 'en')).resolves.toEqual({ status: 'no-match' });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('exposes approved audio, accepted variants, and linked concept parts via /v1/concepts', async () => {
    const drinkSentence = {
      concept_id: 'sent-drink',
      kind: 'sentence',
      level: 3,
      pos: null,
      gloss_en: 'I want to drink water',
      linked_concept_ids: ['word-wota'],
      expressions: [
        {
          expression_id: 'bi-s',
          lang: 'bi',
          text: 'mi wantem dring wota',
          is_primary: true,
          accepted_variants: ['mi wantem drink wota'],
          audio: [{ audio_id: 'aud-1', url: '/media/content-audio/drink.mp3', duration_ms: 1400 }],
        },
        {
          expression_id: 'vi-s',
          lang: 'vi',
          text: 'tôi muốn uống nước',
          is_primary: true,
          accepted_variants: [],
          audio: [],
        },
        {
          expression_id: 'vi-s2',
          lang: 'vi',
          text: 'mình muốn uống nước',
          is_primary: false,
          accepted_variants: [],
          audio: [],
        },
      ],
    };
    const linkedWota = {
      concept_id: 'word-wota',
      kind: 'word',
      level: 1,
      pos: 'noun',
      gloss_en: 'water',
      expressions: [
        { expression_id: 'bi-w', lang: 'bi', text: 'wota', is_primary: true, accepted_variants: [], audio: [] },
        { expression_id: 'vi-w', lang: 'vi', text: 'nước', is_primary: true, accepted_variants: [], audio: [] },
      ],
    };

    fetcher
      .mockResolvedValueOnce(Response.json({ items: [drinkSentence] }))
      .mockResolvedValueOnce(Response.json({ items: [linkedWota] }));

    const reply = await askYumi('mi wantem dring wota nghĩa là gì?', 'vi');
    expect(reply).toMatchObject({
      status: 'dictionary',
      mode: 'keyword',
      matches: [{
        id: 'sent-drink',
        bi: 'mi wantem dring wota',
        vi: 'tôi muốn uống nước',
        kind: 'sentence',
        biVariants: ['mi wantem drink wota'],
        viVariants: ['mình muốn uống nước'],
        biAudioUrl: '/media/content-audio/drink.mp3',
        linkedParts: [{ id: 'word-wota', bi: 'wota', vi: 'nước', en: 'water', pos: 'noun' }],
      }],
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
    const [secondRequest] = fetcher.mock.calls[1];
    const secondUrl = new URL(secondRequest instanceof Request ? secondRequest.url : secondRequest);
    expect(secondUrl.pathname).toBe('/v1/concepts');
    expect(secondUrl.searchParams.get('ids')).toBe('word-wota');
  });

  it('explains solwota and haos kapa from APiCS without a model call', async () => {
    enableModel();

    const solwota = await askYumi('solwota nghĩa là gì?', 'vi');
    expect(solwota).toMatchObject({
      status: 'compound',
      mode: 'keyword',
      match: {
        word: 'solwota',
        meaning: 'Biển',
        parts: [
          { word: 'sol', meaning: 'muối' },
          { word: 'wota', meaning: 'nước' },
        ],
        source: '23-6',
        sourceUrl: 'https://apics-online.info/sentences/23-6',
      },
      sources: [
        { id: 'compounds', href: '/play/compounds' },
        { id: 'apics-23-6', href: 'https://apics-online.info/sentences/23-6', external: true },
      ],
    });

    const haosKapa = await askYumi('tách từ haos kapa', 'vi');
    expect(haosKapa).toMatchObject({
      status: 'compound',
      match: {
        word: 'haos kapa',
        meaning: 'Nhà mái tôn',
        parts: [
          { word: 'haos', meaning: 'nhà' },
          { word: 'kapa', meaning: 'tôn lợp mái' },
        ],
      },
    });

    const englishBreak = await askYumi('break down bun kokonas', 'en');
    expect(englishBreak).toMatchObject({
      status: 'compound',
      match: {
        word: 'bun kokonas',
        meaning: 'Coconut leaf rib',
      },
    });

    expect(fetcher).not.toHaveBeenCalled();

    // Searching for “wota” must not select the compound “solwota”.
    fetcher.mockResolvedValueOnce(Response.json({
      items: [{
        concept_id: 'wota',
        kind: 'word',
        level: 1,
        expressions: [
          { expression_id: 'b', lang: 'bi', text: 'wota', is_primary: true, accepted_variants: [], audio: [] },
          { expression_id: 'v', lang: 'vi', text: 'nước', is_primary: true, accepted_variants: [], audio: [] },
        ],
      }],
    }));
    await expect(askYumi('wota nghĩa là gì?', 'vi')).resolves.toMatchObject({
      status: 'dictionary',
      matches: [{ bi: 'wota', vi: 'nước' }],
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
