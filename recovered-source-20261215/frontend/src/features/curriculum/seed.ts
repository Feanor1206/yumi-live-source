import { createHash } from 'node:crypto';
import fixture from '@/mocks/sample-import.json';
import type { PracticeUnit } from './rounds';

// Sample-only. The digest binds every external ID to the exact expressions and
// lesson membership audited against both hold sets. Reaudit any changed seed.
const reviewedSeed = '1b0d529b35f90520586c0b64ba6999e5ce19e71931ae059bb12d56c7c325d401';
const withheldPair = 'people.pikinini';

export function sampleUnits(source = fixture): PracticeUnit[] {
  if (process.env.NEXT_PUBLIC_API_MOCK !== 'true') return [];
  if (createHash('sha256').update(JSON.stringify(source)).digest('hex') !== reviewedSeed) return [];

  const course = source.courses.find((c) => c.slug === 'vi-learn-bislama' && c.status === 'published');
  if (!course) return [];
  const published = new Map(source.concepts.filter((c) =>
    c.status === 'published' && c.external_id !== withheldPair,
  ).map((c) => [c.external_id, c]));
  return course.units.flatMap((unit) => unit.lessons.filter((lesson) =>
    lesson.status === 'published',
  ).map((lesson) => ({
    id: lesson.external_id,
    title: lesson.title,
    cards: lesson.items.flatMap(({ concept: id, role }) => {
      const source = published.get(id);
      if (!source || role !== 'new') return [];
      function primary(lang: 'bi' | 'vi') {
        const values = source?.expressions.filter((e) => e.lang === lang && e.is_primary);
        return values?.length === 1 ? values[0].text.trim() : '';
      }
      const bi = primary('bi');
      const vi = primary('vi');
      return bi && vi ? [{ id, bi, vi }] : [];
    }),
  }))).filter((unit) => unit.cards.length > 0);
}
