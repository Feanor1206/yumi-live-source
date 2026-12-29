import type { components as Content } from '@/api/generated/content';
import fixture from './sample-import.json';

type CoursePath = Content['schemas']['CoursePath'];
type BundleConcept = Content['schemas']['BundleConcept'];
type Lesson = Content['schemas']['LessonDetail'];
type Lang = Content['schemas']['BundleExpression']['lang'];

let id = 0;
function seedId() { return `018f0000-0000-7000-8000-${(++id).toString(16).padStart(12, '0')}`; }

function toConceptKind(value: string): BundleConcept['kind'] {
  if (value === 'phrase' || value === 'sentence') return value;
  return 'word';
}

function toLang(value: string): Lang {
  return value === 'vi' ? 'vi' : 'bi';
}

export function mockId() {
  const time = Date.now().toString(16).padStart(12, '0');
  return `${time.slice(0, 8)}-${time.slice(8)}-7${crypto.randomUUID().slice(15)}`;
}

const publishedConcepts = fixture.concepts.filter((item) => item.status === 'published');
const conceptByExternalId = new Map<string, BundleConcept>();

for (const concept of publishedConcepts) {
  conceptByExternalId.set(concept.external_id, {
    concept_id: seedId(),
    kind: toConceptKind(concept.kind),
    level: concept.level ?? 1,
    pos: 'pos' in concept ? concept.pos ?? null : null,
    gloss_en: concept.gloss_en ?? null,
    expressions: concept.expressions.map((expression) => ({
      expression_id: seedId(),
      lang: toLang(expression.lang),
      text: expression.text,
      is_primary: Boolean(expression.is_primary),
      accepted_variants: 'accepted_variants' in expression && Array.isArray(expression.accepted_variants)
        ? [...expression.accepted_variants]
        : [],
      tokens: 'tokens' in expression && Array.isArray(expression.tokens) ? [...expression.tokens] : null,
      audio: [],
    })),
  });
}

for (const concept of publishedConcepts) {
  if (!('links' in concept) || !Array.isArray(concept.links)) continue;
  const built = conceptByExternalId.get(concept.external_id);
  if (!built) continue;
  const linked = concept.links
    .map((externalId) => conceptByExternalId.get(externalId)?.concept_id)
    .filter((conceptId): conceptId is string => typeof conceptId === 'string');
  if (linked.length) built.linked_concept_ids = linked;
}

export const mockConcepts = [...conceptByExternalId.values()];
export const mockLessons = new Map<string, Lesson>();
export const mockPaths: CoursePath[] = fixture.courses.filter((course) => course.status === 'published').map((item) => {
  const course: CoursePath['course'] = {
    id: seedId(),
    slug: item.slug,
    title: item.title,
    status: 'published',
    learner_lang: toLang(item.learner_lang),
    target_lang: toLang(item.target_lang),
  };
  const units = item.units.map((unit) => {
    const unitId = seedId();
    const lessons = unit.lessons.filter((lesson) => lesson.status === 'published').map((lesson) => {
      const lessonId = seedId();
      const vocabulary = lesson.items.filter((entry) => entry.role === 'new')
        .flatMap((entry) => conceptByExternalId.get(entry.concept) ?? []);
      mockLessons.set(lessonId, {
        id: lessonId,
        course_id: course.id,
        unit_id: unitId,
        title: lesson.title,
        vocabulary,
        version: 1,
        tip_markdown: 'tip_markdown' in lesson ? lesson.tip_markdown : undefined,
      });
      return { id: lessonId, position: lesson.position, title: lesson.title, concept_count: vocabulary.length, has_tip: 'tip_markdown' in lesson };
    });
    return { id: unitId, position: unit.position, title: unit.title, lessons };
  });
  return { course, version: 1, units };
});
