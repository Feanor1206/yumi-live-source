import { describe, expect, it } from 'vitest';
import en from './messages/en.json';
import vi from './messages/vi.json';

function flatten(obj: Record<string, unknown>, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      Object.assign(out, flatten(value as Record<string, unknown>, next));
    } else {
      out[next] = String(value);
    }
  }
  return out;
}

function placeholders(message: string): string[] {
  const vars = new Set<string>();
  let depth = 0;
  let buffer = '';
  for (const char of message) {
    if (char === '{') {
      if (depth === 0) buffer = '';
      else buffer += char;
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        const name = buffer.split(',')[0].trim();
        if (name) vars.add(name);
      } else {
        buffer += char;
      }
    } else if (depth > 0) {
      buffer += char;
    }
  }
  return [...vars].sort();
}

describe('i18n message catalogs', () => {
  const viFlat = flatten(vi);
  const enFlat = flatten(en);

  it('uses the same keys in Vietnamese and English', () => {
    expect(Object.keys(viFlat).sort()).toEqual(Object.keys(enFlat).sort());
  });

  it('maintains matching ICU placeholders across both locales', () => {
    for (const key of Object.keys(viFlat)) {
      expect(placeholders(viFlat[key]), `placeholder mismatch for ${key}`).toEqual(placeholders(enFlat[key]));
    }
  });
});
