import { describe, expect, it } from 'vitest';
import {
  getDictionaryStarterTerms,
  getFallbackWordOfDay,
  getLandingGreeting,
  getMemoryStarterPairs,
  getStarterConcepts,
} from './samples';

describe('server-safe content sample helpers', () => {
  it('returns the published greeting, bilingual fallback word, memory pairs, and starter lookup terms', () => {
    expect(getLandingGreeting()).toEqual({ bi: 'halo', vi: 'xin chào' });
    expect(getFallbackWordOfDay('vi')).toMatchObject({ word: 'Tankyu tumas', lang: 'bi', meaningLang: 'vi' });
    expect(getFallbackWordOfDay('en')).toMatchObject({ word: 'Tankyu tumas', lang: 'bi', meaningLang: 'en' });
    expect(getMemoryStarterPairs().length).toBeGreaterThanOrEqual(6);
    expect(getDictionaryStarterTerms()).toEqual(['halo', 'tankyu tumas', 'wota', 'kakae']);
  });

  it('returns BundleConcept starter concepts with resolved linked_concept_ids', () => {
    const concepts = getStarterConcepts();
    expect(concepts.length).toBeGreaterThanOrEqual(10);

    const byBi = new Map(
      concepts.map((concept) => [
        concept.expressions.find((expr) => expr.lang === 'bi' && expr.is_primary)?.text ?? '',
        concept,
      ]),
    );
    const wota = byBi.get('wota');
    const drinkWater = byBi.get('mi wantem dring wota');
    expect(wota).toBeDefined();
    expect(drinkWater?.kind).toBe('sentence');
    expect(drinkWater?.linked_concept_ids).toEqual([wota?.concept_id]);
  });
});
