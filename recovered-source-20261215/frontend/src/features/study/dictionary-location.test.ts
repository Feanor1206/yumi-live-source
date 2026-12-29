import { describe, expect, it } from 'vitest';
import { lookupUrl, parseLookup, readLookup } from './dictionary-location';

describe('a shareable two-way dictionary lookup', () => {
  it('uses the same limits and language validation on initial load and Back/Forward', () => {
    expect(readLookup('?q=xin+ch%C3%A0o&lang=vi')).toEqual({ text: 'xin chào', language: 'vi' });
    expect(parseLookup('   wota ', 'anything')).toEqual({ text: 'wota', language: '' });
    expect(parseLookup(' ', 'vi')).toEqual({ text: '', language: '' });
    expect(readLookup('?q=x&q=y&lang=vi')).toEqual({ text: '', language: '' });
    expect(readLookup('?q=halo&lang=bi&lang=vi')).toEqual({ text: 'halo', language: '' });
    expect(parseLookup('x'.repeat(101), 'bi')).toEqual({ text: '', language: '' });
  });

  it('preserves the locale, unrelated parameters and anchor; special characters round-trip', () => {
    const base = 'https://example.test/vi/dictionary?from=lesson#lookup';
    const lookup = { text: 'cảm ơn & + ?', language: 'vi' } as const;
    const url = lookupUrl(base, lookup);
    expect(readLookup(url.search)).toEqual(lookup);
    expect(lookupUrl(url.href, { text: '', language: '' }).href).toBe(base);
  });
});
