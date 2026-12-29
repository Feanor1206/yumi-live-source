import { afterEach, expect, it, vi } from 'vitest';
import fixture from '@/mocks/sample-import.json';
import { sampleUnits } from './seed';

afterEach(() => vi.unstubAllEnvs());

it('allows only the three pinned published sample lessons, never the held pair', () => {
  vi.stubEnv('NEXT_PUBLIC_API_MOCK', 'true');
  const units = sampleUnits();
  expect(units.map((unit) => unit.cards.length)).toEqual([4, 3, 5]);
  const cards = units.flatMap((unit) => unit.cards);
  expect(new Set(cards.map((card) => card.id))).toHaveLength(12);
  const held = fixture.concepts.find((entry) => entry.external_id === 'people.pikinini')!;
  expect(cards.some((card) => card.id === held.external_id)).toBe(false);
  const blocked = (lang: string) => held.expressions.find((e) => e.lang === lang && e.is_primary)?.text;
  for (const card of cards) {
    expect(card.bi && card.vi).toBeTruthy();
    expect(card.bi === blocked('bi') && card.vi === blocked('vi')).toBe(false);
    expect(fixture.concepts.find((c) => c.external_id === card.id)?.status).toEqual('published');
    expect(Object.keys(card).sort()).toEqual(['bi', 'id', 'vi']);
  }
});

it('never uses fixture data when the mock switch is absent or false', () => {
  for (const setting of [undefined, 'false', '1']) {
    vi.stubEnv('NEXT_PUBLIC_API_MOCK', setting);
    expect(sampleUnits()).toEqual([]);
  }
});

it('refuses unknown revisions, ID substitution or changed publication state', () => {
  vi.stubEnv('NEXT_PUBLIC_API_MOCK', 'true');
  for (const change of [
    (f: typeof fixture) => { f.concepts[0].status = 'in_review'; },
    (f: typeof fixture) => { f.concepts[0].external_id = 'w-000'; },
    (f: typeof fixture) => { f.courses[0].units[0].lessons[0].status = 'draft'; },
    (f: typeof fixture) => { f.concepts[0].expressions = f.concepts.at(-1)!.expressions; },
  ]) {
    const copy = structuredClone(fixture);
    change(copy);
    expect(sampleUnits(copy)).toEqual([]);
  }
});
