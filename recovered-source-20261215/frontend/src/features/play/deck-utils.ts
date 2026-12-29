import type { components as Content } from '@/api/generated/content';
import type { GradeLang } from '@/features/grading/grade';

type BundleConcept = Content['schemas']['BundleConcept'];

export const APICS_SENTENCE_BASE = 'https://apics-online.info/sentences/';
export const APICS_LICENSE_URL = 'https://creativecommons.org/licenses/by/4.0/';

function hashString(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function deterministicOrder<T>(items: readonly T[], seedKey: string): T[] {
  return [...items]
    .map((item, idx) => ({ item, rank: hashString(`${seedKey}:${idx}:${String(item)}`) }))
    .sort((left, right) => left.rank - right.rank)
    .map(({ item }) => item);
}

export function primaryExpression(concept: BundleConcept, lang: GradeLang) {
  return concept.expressions.find((expr) => expr.lang === lang && expr.is_primary)
    ?? concept.expressions.find((expr) => expr.lang === lang)
    ?? null;
}

export function wordsOf(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}

export function maskInitials(text: string): string {
  return wordsOf(text)
    .map((word) => {
      const chars = Array.from(word);
      return chars
        .map((char, idx) => (idx === 0 || !/[\p{L}\p{N}]/u.test(char) ? char : '_'))
        .join(' ');
    })
    .join('   ');
}
