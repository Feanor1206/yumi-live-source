import { describe, expect, it } from 'vitest';
import type { Concept } from '@/features/study/hooks';
import { buildGlossIndex, lookupGloss, segmentGlossableText } from './gloss-index';

describe('Word lookup', () => {
  it('never labels a Vietnamese pronunciation as a Bislama recording', () => {
    const base = { is_primary: true, accepted_variants: [], audio: [] };
    const concept: Concept = {
      concept_id: 'c-wota', kind: 'word', level: 1,
      expressions: [
        { ...base, expression_id: 'b', lang: 'bi', text: 'wota' },
        { ...base, expression_id: 'v', lang: 'vi', text: 'nước',
          audio: [{ audio_id: 'v-audio', url: '/vi-water.mp3', duration_ms: 550 }] },
      ],
    };
    expect(lookupGloss('nước', buildGlossIndex({ concepts: [concept], lang: 'vi' }))).not.toHaveProperty('audioUrl');
    concept.expressions[0].audio = [{ audio_id: 'b-audio', url: '/bi-water.mp3', duration_ms: 600 }];
    expect(lookupGloss('nước', buildGlossIndex({ concepts: [concept], lang: 'vi' }))?.audioUrl).toBe('/bi-water.mp3');
  });

  it('finds starter words, compound parts and alternate spellings', () => {
    const index = buildGlossIndex({ lang: 'bi' });

    expect(lookupGloss('halo', index)).toMatchObject({ bi: 'halo', vi: 'xin chào', en: 'hello', source: 'concept' });
    expect(lookupGloss('wota', index)).toMatchObject({ bi: 'wota', vi: 'nước', en: 'water', source: 'concept' });
    expect(lookupGloss('haos', index)).toMatchObject({ bi: 'haos', vi: 'nhà', en: 'house', source: 'concept' });
    expect(lookupGloss('lukim yu', index)).toMatchObject({ bi: 'lukim yu', vi: 'hẹn gặp lại', source: 'concept' });
    expect(lookupGloss('gud moning', index)).toMatchObject({ bi: 'gud moning', vi: 'chào buổi sáng', source: 'concept' });

    expect(lookupGloss('solwota', index)).toMatchObject({ bi: 'solwota', vi: 'Biển', en: 'Sea', source: 'compound' });
    expect(lookupGloss('sol', index)).toMatchObject({ bi: 'sol', vi: 'muối', en: 'salt', source: 'compound_part' });
    expect(lookupGloss('kapa', index)).toMatchObject({ bi: 'kapa', vi: 'tôn lợp mái', en: 'roofing metal', source: 'compound_part' });
    expect(lookupGloss('kamaot', index)).toMatchObject({ bi: 'kamaot', vi: 'Đi ra', en: 'Come out', source: 'compound' });
    expect(lookupGloss('tokabaot', index)).toMatchObject({ bi: 'tokabaot', vi: 'Nói về', en: 'Talk about', source: 'compound' });
    expect(lookupGloss('bun', index)).toMatchObject({ bi: 'bun', vi: 'xương', en: 'bone', source: 'compound_part' });
    expect(lookupGloss('kokonas', index)).toMatchObject({ bi: 'kokonas', vi: 'dừa', en: 'coconut', source: 'compound_part' });
    expect(lookupGloss('pijin', index)).toMatchObject({ bi: 'pijin', vi: 'chim', en: 'bird', source: 'compound_part' });
    expect(lookupGloss('blong', index)).toMatchObject({ bi: 'blong', vi: 'gắn với', en: 'of', source: 'compound_part' });

    expect(lookupGloss('blo', index)?.bi).toBe('blong');
    expect(lookupGloss('tangkyu tumas', index)?.bi).toBe('tankyu tumas');
    expect(lookupGloss('mi orait', index)?.bi).toBe('mi oraet');

    expect(lookupGloss('Kokonat', index)).toBeNull();
    expect(lookupGloss('confemem', index)).toBeNull();
    expect(lookupGloss('not-a-bislama-word', index)).toBeNull();
  });

  it('prefers live published concepts with audio over starter stubs', () => {
    const liveConcept: Concept = {
      concept_id: '018f9999-0000-7000-8000-000000000001',
      kind: 'word',
      level: 1,
      pos: 'noun',
      gloss_en: 'water',
      expressions: [
        {
          expression_id: '018f9999-0000-7000-8000-000000000002',
          lang: 'bi',
          text: 'wota',
          is_primary: true,
          accepted_variants: [],
          tokens: null,
          audio: [{ audio_id: 'a1', url: '/media/content-audio/wota.mp3', duration_ms: 800 }],
        },
        {
          expression_id: '018f9999-0000-7000-8000-000000000003',
          lang: 'vi',
          text: 'nước',
          is_primary: true,
          accepted_variants: [],
          tokens: null,
          audio: [],
        },
      ],
    };

    const index = buildGlossIndex({ concepts: [liveConcept], lang: 'bi' });
    const entry = lookupGloss('wota', index);
    expect(entry).toMatchObject({
      id: liveConcept.concept_id,
      bi: 'wota',
      vi: 'nước',
      audioUrl: '/media/content-audio/wota.mp3',
    });
  });

  it('matches the longest phrase without crossing punctuation', () => {
    const index = buildGlossIndex({ lang: 'bi' });

    const hotelLine = 'Yu welkam, lukim yu.';
    const segments = segmentGlossableText(hotelLine, index);
    expect(segments.map((s) => s.text).join('')).toBe(hotelLine);
    const glossed = segments.filter((s) => s.kind === 'gloss');
    expect(glossed.map((s) => s.text)).toEqual(['lukim yu']);
    expect(glossed[0]?.entry.vi).toBe('hẹn gặp lại');

    const punctuated = 'Halo, wota!';
    const punctuatedSegments = segmentGlossableText(punctuated, index);
    expect(punctuatedSegments.map((s) => s.text).join('')).toBe(punctuated);
    expect(punctuatedSegments.filter((s) => s.kind === 'gloss').map((s) => s.text)).toEqual(['Halo', 'wota']);

    const variantLine = 'nem blo mi Hoang';
    const variantSegments = segmentGlossableText(variantLine, index);
    expect(variantSegments.map((s) => s.text).join('')).toBe(variantLine);
    expect(variantSegments.filter((s) => s.kind === 'gloss').map((s) => ({
      text: s.text,
      bi: s.entry.bi,
    }))).toEqual([{ text: 'blo', bi: 'blong' }]);
  });
});
