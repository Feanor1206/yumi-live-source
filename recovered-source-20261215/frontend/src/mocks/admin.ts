import { http, HttpResponse } from 'msw';
import type { components as Content, operations as ContentOps } from '@/api/generated/content';
import type { components as Identity } from '@/api/generated/identity';
import { canAuthorContent } from '@/features/admin/workflow';
import { mockConcepts, mockId, mockLessons, mockPaths } from './data';
import { adminRoles, api, authHandler, authorRoles, editorRoles, paginate, problem, readJson, reviewerRoles } from './http';
import fixture from './sample-import.json';
import { mockAudioUrl } from './speech';
import { saveMockState } from './state';

type Schema = Content['schemas'];
type Concept = Schema['AdminConcept'];
type Course = Schema['Course'];
type Roles = Identity['schemas']['User']['roles'];

const initialTime = new Date(0).toISOString();
const concepts: Concept[] = mockConcepts.map((entry) => ({
  id: entry.concept_id, kind: entry.kind, pos: entry.pos, level: entry.level, gloss_en: entry.gloss_en,
  tags: [], status: 'published', linked_concept_ids: [], updated_at: initialTime,
  expressions: entry.expressions.map((e) => ({
    id: e.expression_id, concept_id: entry.concept_id, lang: e.lang, text: e.text, accepted_variants: e.accepted_variants,
    is_primary: e.is_primary, tokens: e.tokens, register: 'neutral', audio: [],
  })),
}));
const courses = mockPaths.map((path) => ({ ...path.course }));
const units: Schema['Unit'][] = mockPaths.flatMap((path) => path.units.map((unit) => ({
  id: unit.id, course_id: path.course.id, title: unit.title, position: unit.position, description: unit.description,
})));
const lessons: Schema['AdminLesson'][] = mockPaths.flatMap((path) => path.units.flatMap((unit) => unit.lessons.map((lesson) => ({
  id: lesson.id, unit_id: unit.id, course_id: path.course.id, title: lesson.title, position: lesson.position,
  status: 'published', version: 1, tip_markdown: mockLessons.get(lesson.id)?.tip_markdown,
  items: mockLessons.get(lesson.id)?.vocabulary.map((concept, index) => ({ concept_id: concept.concept_id, role: 'new', position: index + 1 })) ?? [],
}))));
const variants: Schema['OrthographyVariant'][] = fixture.orthography_variants.map((item) => ({ ...item, lang: 'bi' }));

function update<T extends { id: string }>(items: T[], id: unknown, body: Partial<T>) {
  const item = items.find((entry) => entry.id === id);
  return item ? HttpResponse.json(Object.assign(item, body)) : problem(404, 'NOT_FOUND');
}

function expressionById(id: unknown) {
  return concepts.flatMap((item) => item.expressions).find((entry) => entry.id === id);
}

function canPatchContent(roles: Roles, patch: Schema['CoursePatch'] | Schema['ConceptPatch']) {
  return canAuthorContent(roles) || (patch.status !== undefined && Object.keys(patch).length === 1);
}

export const adminHandlers = [
  http.get(api('identity', '/v1/admin/users'), ({ request }) => authHandler((_user, state) => {
    const q = new URL(request.url).searchParams.get('q')?.trim().toLowerCase() ?? '';
    const items = state.accounts.map(({ user }) => user).filter((item) => `${item.email} ${item.display_name}`.toLowerCase().includes(q));
    return HttpResponse.json(paginate(request, items));
  }, request, adminRoles)),
  http.put(api('identity', '/v1/admin/users/:user_id/roles'), ({ request, params }) => authHandler(async (_user, state) => {
    const target = state.accounts.find(({ user }) => user.id === params.user_id);
    if (!target) return problem(404, 'NOT_FOUND');
    const { roles } = await readJson<{ roles: Roles }>(request);
    target.user.roles = [...new Set<Roles[number]>(['learner', ...roles])];
    saveMockState(state);
    return HttpResponse.json(target.user);
  }, request, adminRoles)),
  http.get(api('content', '/v1/admin/courses'), ({ request }) => authHandler(() => HttpResponse.json({ items: courses }), request, editorRoles)),
  http.post(api('content', '/v1/admin/courses'), ({ request }) => authHandler(async () => {
    const body = await readJson<Schema['CourseInput']>(request);
    if (courses.some(({ slug }) => slug === body.slug)) return problem(409, 'CONFLICT');
    const course: Course = { ...body, id: mockId(), status: 'draft' };
    courses.push(course);
    return HttpResponse.json(course, { status: 201 });
  }, request, authorRoles)),
  http.patch(api('content', '/v1/admin/courses/:course_id'), ({ request, params }) => authHandler(async (user) => {
    const patch = await readJson<Schema['CoursePatch']>(request);
    if (!canPatchContent(user.roles, patch)) return problem(403, 'FORBIDDEN');
    return update(courses, params.course_id, patch);
  }, request, editorRoles)),
  http.post(api('content', '/v1/admin/courses/:course_id/units'), ({ request, params }) => authHandler(async () => {
    const course = courses.find(({ id }) => id === params.course_id);
    if (!course) return problem(404, 'NOT_FOUND');
    const unit: Schema['Unit'] = { ...await readJson<Schema['UnitInput']>(request), id: mockId(), course_id: course.id };
    units.push(unit);
    return HttpResponse.json(unit, { status: 201 });
  }, request, authorRoles)),
  http.patch(api('content', '/v1/admin/units/:unit_id'), ({ request, params }) => authHandler(async () => (
    update(units, params.unit_id, await readJson<Schema['UnitInput']>(request))
  ), request, authorRoles)),
  http.post(api('content', '/v1/admin/units/:unit_id/lessons'), ({ request, params }) => authHandler(async () => {
    const unit = units.find(({ id }) => id === params.unit_id);
    if (!unit) return problem(404, 'NOT_FOUND');
    const lesson: Schema['AdminLesson'] = {
      ...await readJson<Schema['LessonInput']>(request),
      id: mockId(),
      unit_id: unit.id,
      course_id: unit.course_id,
      version: 1,
      status: 'draft',
      items: [],
    };
    lessons.push(lesson);
    return HttpResponse.json(lesson, { status: 201 });
  }, request, authorRoles)),
  http.get(api('content', '/v1/admin/lessons/:lesson_id'), ({ request, params }) => authHandler(() => {
    const lesson = lessons.find(({ id }) => id === params.lesson_id);
    return lesson ? HttpResponse.json(lesson) : problem(404, 'NOT_FOUND');
  }, request, editorRoles)),
  http.patch(api('content', '/v1/admin/lessons/:lesson_id'), ({ request, params }) => authHandler(async () => (
    update(lessons, params.lesson_id, await readJson<Schema['LessonInput']>(request))
  ), request, authorRoles)),
  http.put(api('content', '/v1/admin/lessons/:lesson_id/items'), ({ request, params }) => authHandler(async () => {
    const lesson = lessons.find(({ id }) => id === params.lesson_id);
    if (!lesson) return problem(404, 'NOT_FOUND');
    if (lesson.status !== 'draft') return problem(422, 'VALIDATION_FAILED');
    const { items } = await readJson<{ items: Schema['LessonItem'][] }>(request);
    lesson.items = items;
    return HttpResponse.json(lesson);
  }, request, authorRoles)),
  http.post(api('content', '/v1/admin/lessons/:lesson_id/publish'), ({ request, params }) => authHandler(() => {
    const lesson = lessons.find(({ id }) => id === params.lesson_id);
    if (!lesson) return problem(404, 'NOT_FOUND');
    const course = courses.find(({ id }) => id === lesson.course_id);
    if (!course) return problem(404, 'NOT_FOUND');
    const errors = [];
    if (lesson.items.length < 3) errors.push({ field: 'items', message: 'At least three lesson items are required' });
    if (lesson.status === 'archived') errors.push({ field: 'status', message: 'An archived lesson cannot be published' });
    for (const { concept_id } of lesson.items) {
      const concept = concepts.find(({ id }) => id === concept_id);
      const translated = [course.learner_lang, course.target_lang].every((lang) =>
        concept?.expressions.some((entry) => entry.lang === lang && entry.is_primary));
      if (concept?.status !== 'published' || !translated) {
        errors.push({ field: concept_id, message: 'A published concept with two primary translations is required' });
      }
    }
    if (errors.length) return problem(409, 'LESSON_NOT_PUBLISHABLE', errors);
    return update(lessons, params.lesson_id, { status: 'published', version: lesson.version + 1, published_at: new Date().toISOString() });
  }, request, reviewerRoles)),
  http.get(api('content', '/v1/admin/concepts'), ({ request }) => authHandler(() => {
    const q = new URL(request.url).searchParams;
    const term = q.get('q')?.toLowerCase();
    const kind = q.get('kind');
    const status = q.get('status');
    const missingLang = q.get('missing_lang');
    const filtered = concepts.filter((item) => (!kind || item.kind === kind)
      && (!status || item.status === status)
      && (!term || item.expressions.some((entry) => entry.text.toLowerCase().includes(term)))
      && (!missingLang || !item.expressions.some((entry) => entry.lang === missingLang && entry.is_primary)));
    return HttpResponse.json(paginate(request, filtered));
  }, request, editorRoles)),
  http.post(api('content', '/v1/admin/concepts'), ({ request }) => authHandler(async () => {
    const body = await readJson<Schema['ConceptInput']>(request);
    const concept: Concept = { level: 1, tags: [], linked_concept_ids: [], ...body, id: mockId(), updated_at: new Date().toISOString(), status: 'draft', expressions: [] };
    concepts.push(concept);
    return HttpResponse.json(concept, { status: 201 });
  }, request, authorRoles)),
  http.get(api('content', '/v1/admin/concepts/:concept_id'), ({ request, params }) => authHandler(() => {
    const concept = concepts.find(({ id }) => id === params.concept_id);
    return concept ? HttpResponse.json(concept) : problem(404, 'NOT_FOUND');
  }, request, editorRoles)),
  http.patch(api('content', '/v1/admin/concepts/:concept_id'), ({ request, params }) => authHandler(async (user) => {
    const patch = await readJson<Schema['ConceptPatch']>(request);
    if (!canPatchContent(user.roles, patch)) return problem(403, 'FORBIDDEN');
    return update(concepts, params.concept_id, patch);
  }, request, editorRoles)),
  http.post(api('content', '/v1/admin/concepts/:concept_id/expressions'), ({ request, params }) => authHandler(async () => {
    const concept = concepts.find(({ id }) => id === params.concept_id);
    if (!concept) return problem(404, 'NOT_FOUND');
    const entry: Schema['Expression'] = {
      is_primary: false, accepted_variants: [], register: 'neutral', ...await readJson<Schema['ExpressionInput']>(request),
      id: mockId(), concept_id: concept.id, audio: [],
    };
    concept.expressions.push(entry);
    return HttpResponse.json(entry, { status: 201 });
  }, request, authorRoles)),
  http.patch(api('content', '/v1/admin/expressions/:expression_id'), ({ request, params }) => authHandler(async () => {
    const entry = expressionById(params.expression_id);
    return entry ? HttpResponse.json(Object.assign(entry, await readJson<Schema['ExpressionInput']>(request))) : problem(404, 'NOT_FOUND');
  }, request, authorRoles)),
  http.delete(api('content', '/v1/admin/expressions/:expression_id'), ({ request, params }) => authHandler(() => {
    const concept = concepts.find((item) => item.expressions.some(({ id }) => id === params.expression_id));
    if (!concept) return problem(404, 'NOT_FOUND');
    if (concept.status !== 'draft') return problem(409, 'CONFLICT');
    concept.expressions = concept.expressions.filter(({ id }) => id !== params.expression_id);
    return new HttpResponse(null, { status: 204 });
  }, request, authorRoles)),
  http.post(api('content', '/v1/admin/expressions/:expression_id/audio'), ({ request, params }) => authHandler(async () => {
    const entry = expressionById(params.expression_id);
    if (!entry) return problem(404, 'NOT_FOUND');
    const { speaker_label, source_key } = await readJson<ContentOps['adminAttachAudio']['requestBody']['content']['application/json']>(request);
    const clip: Schema['ExpressionAudio'] = {
      id: mockId(), expression_id: entry.id, status: 'candidate', created_at: new Date().toISOString(), origin: 'cms', speaker_label, url: mockAudioUrl(source_key),
    };
    entry.audio.push(clip);
    return HttpResponse.json(clip, { status: 202 });
  }, request, authorRoles)),
  http.get(api('content', '/v1/admin/audio'), ({ request }) => authHandler(() => {
    const status = new URL(request.url).searchParams.get('status') ?? 'candidate';
    const audio = concepts.flatMap((item) => item.expressions.flatMap((entry) => entry.audio)).filter((item) => item.status === status);
    return HttpResponse.json(paginate(request, audio));
  }, request, reviewerRoles)),
  http.patch(api('content', '/v1/admin/audio/:audio_id'), ({ request, params }) => authHandler(async () => (
    update(
      concepts.flatMap((item) => item.expressions.flatMap((entry) => entry.audio)),
      params.audio_id,
      await readJson<{ status: 'approved' | 'rejected' }>(request),
    )
  ), request, reviewerRoles)),
  http.get(api('content', '/v1/admin/orthography-variants'), ({ request }) => authHandler(() => HttpResponse.json({ items: variants }), request, adminRoles)),
  http.put(api('content', '/v1/admin/orthography-variants'), ({ request }) => authHandler(async () => {
    const { items } = await readJson<{ items: Schema['OrthographyVariant'][] }>(request);
    variants.splice(0, variants.length, ...items);
    return HttpResponse.json({ items: variants });
  }, request, adminRoles)),
  http.post(api('content', '/v1/admin/import'), ({ request }) => authHandler(async () => {
    const body = await readJson<ContentOps['adminImport']['requestBody']['content']['application/json']>(request);
    if (body.format_version !== 1 || !Array.isArray(body.concepts)) {
      return problem(422, 'IMPORT_INVALID', [{ field: 'format_version', message: 'Invalid import document' }]);
    }
    const dry_run = new URL(request.url).searchParams.get('dry_run') === 'true';
    return HttpResponse.json({ dry_run, created: {}, updated: {}, unchanged: { concepts: body.concepts.length, courses: body.courses?.length ?? 0 }, errors: [] });
  }, request, adminRoles)),
  http.get(api('content', '/v1/admin/export'), ({ request }) => authHandler(() => {
    const id = new URL(request.url).searchParams.get('course_id');
    const slug = courses.find((item) => item.id === id)?.slug;
    const data = fixture.courses.find((item) => item.slug === slug);
    return data ? HttpResponse.json({ ...fixture, courses: [data] }) : problem(404, 'NOT_FOUND');
  }, request, adminRoles)),
];
