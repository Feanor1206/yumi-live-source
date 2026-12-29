import type { DictionaryLanguage } from './hooks';

export type DictionaryLookup = { text: string; language: DictionaryLanguage };

export function parseLookup(q: unknown, lang: unknown): DictionaryLookup {
  const text = typeof q === 'string' && q.length <= 100 ? q.trim() : '';
  return { text, language: text && (lang === 'bi' || lang === 'vi') ? lang : '' };
}

export function readLookup(search: string): DictionaryLookup {
  const params = new URLSearchParams(search);
  const single = (key: string) => {
    const values = params.getAll(key);
    return values.length === 1 ? values[0] : undefined;
  };
  return parseLookup(single('q'), single('lang'));
}

export function lookupUrl(href: string, lookup: DictionaryLookup): URL {
  const url = new URL(href);
  if (lookup.text) url.searchParams.set('q', lookup.text);
  else url.searchParams.delete('q');
  if (lookup.language && lookup.text) url.searchParams.set('lang', lookup.language);
  else url.searchParams.delete('lang');
  return url;
}
