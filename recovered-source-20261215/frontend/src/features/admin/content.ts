'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { content, requireData, requireOk } from '@/api/client';
import type { components, operations } from '@/api/generated/content';
import { uploadAudio } from '@/features/speech/use-recording';

type Schema = components['schemas'];
export type Concept = Schema['AdminConcept'];
export type ConceptKind = Schema['ConceptKind'];
export type Course = Schema['Course'];
export type CourseInput = Schema['CourseInput'];
export type Unit = Schema['Unit'];
export type Lesson = Schema['AdminLesson'];
export type LessonItem = Schema['LessonItem'];
export type Expression = Schema['Expression'];
export type ExpressionInput = Schema['ExpressionInput'];
export type VocabularyQuery = NonNullable<operations['adminListConcepts']['parameters']['query']>;
export type ImportDocument = operations['adminImport']['requestBody']['content']['application/json'];
export type Status = Schema['PublishStatus'];

const coursePath = (id: string) => ({ path: { course_id: id } });
const unitPath = (id: string) => ({ path: { unit_id: id } });
const lessonPath = (id: string) => ({ path: { lesson_id: id } });
const lessonKey = (id: string) => ['cms', 'lesson', id] as const;
const conceptPath = (id: string) => ({ path: { concept_id: id } });
const expressionPath = (id: string) => ({ path: { expression_id: id } });

export function useAdminCourses() {
  return useQuery({ queryKey: ['cms', 'courses'], queryFn: async () => requireData(await content.GET('/v1/admin/courses')).items });
}

export function usePublishedPath(id: string) {
  return useQuery({ queryKey: ['courses', id, 'path'], enabled: !!id, staleTime: 60_000,
    queryFn: async () => requireData(await content.GET('/v1/courses/{course_id}/path', { params: coursePath(id) })) });
}

export function useAdminConcepts(filter: VocabularyQuery) {
  return useQuery({ queryKey: ['cms', 'concepts', filter], queryFn: async () => requireData(await content.GET('/v1/admin/concepts', { params: { query: filter } })) });
}

export function useAdminConcept(id: string) {
  return useQuery({ queryKey: ['cms', 'concept', id], queryFn: async () => requireData(await content.GET('/v1/admin/concepts/{concept_id}', { params: conceptPath(id) })) });
}

export function useAdminLesson(id: string) {
  return useQuery({ queryKey: lessonKey(id), enabled: !!id,
    queryFn: async () => requireData(await content.GET('/v1/admin/lessons/{lesson_id}', { params: lessonPath(id) })) });
}

export function useAdminAudio(cursor?: string) {
  return useQuery({ queryKey: ['cms', 'audio', cursor], queryFn: async () => requireData(await content.GET('/v1/admin/audio', { params: { query: { status: 'candidate', cursor } } })) });
}

export function useOrthography() {
  return useQuery({ queryKey: ['cms', 'orthography'], queryFn: async () => requireData(await content.GET('/v1/admin/orthography-variants')).items });
}

export function useCmsSave<T, R>(send: (input: T) => Promise<R>) {
  const cache = useQueryClient();
  return useMutation({ mutationFn: send, onSuccess: () => {
    void cache.invalidateQueries({ queryKey: ['cms'] });
    void cache.invalidateQueries({ queryKey: ['courses'] });
    void cache.invalidateQueries({ queryKey: ['lessons'] });
    void cache.invalidateQueries({ queryKey: ['dictionary'] });
  } });
}

export function useSaveLessonItems() {
  const cache = useQueryClient();
  return useCmsSave(async (input: Parameters<typeof cms.replaceItems>[0]) => {
    const lesson = await cms.replaceItems(input);
    cache.setQueryData(lessonKey(input.id), lesson);
    return lesson;
  });
}

export const cms = {
  createCourse: async (body: CourseInput) => requireData(await content.POST('/v1/admin/courses', { body })),
  updateCourse: async ({ id, body }: { id: string; body: Schema['CoursePatch'] }) => requireData(await content.PATCH('/v1/admin/courses/{course_id}', { params: coursePath(id), body })),
  createUnit: async ({ courseId, body }: { courseId: string; body: Schema['UnitInput'] }) => requireData(await content.POST('/v1/admin/courses/{course_id}/units', { params: coursePath(courseId), body })),
  updateUnit: async ({ id, body }: { id: string; body: Schema['UnitInput'] }) => requireData(await content.PATCH('/v1/admin/units/{unit_id}', { params: unitPath(id), body })),
  createLesson: async ({ unitId, body }: { unitId: string; body: Schema['LessonInput'] }) => requireData(await content.POST('/v1/admin/units/{unit_id}/lessons', { params: unitPath(unitId), body })),
  updateLesson: async ({ id, body }: { id: string; body: Schema['LessonInput'] }) => requireData(await content.PATCH('/v1/admin/lessons/{lesson_id}', { params: lessonPath(id), body })),
  replaceItems: async ({ id, items }: { id: string; items: LessonItem[] }) => requireData(await content.PUT('/v1/admin/lessons/{lesson_id}/items', { params: lessonPath(id), body: { items } })),
  publish: async (id: string) => requireData(await content.POST('/v1/admin/lessons/{lesson_id}/publish', { params: lessonPath(id) })),
  createConcept: async (body: Schema['ConceptInput']) => requireData(await content.POST('/v1/admin/concepts', { body })),
  updateConcept: async ({ id, body }: { id: string; body: Schema['ConceptPatch'] }) => requireData(await content.PATCH('/v1/admin/concepts/{concept_id}', { params: conceptPath(id), body })),
  createExpression: async ({ conceptId, body }: { conceptId: string; body: ExpressionInput }) => requireData(await content.POST('/v1/admin/concepts/{concept_id}/expressions', { params: conceptPath(conceptId), body })),
  updateExpression: async ({ id, body }: { id: string; body: ExpressionInput }) => requireData(await content.PATCH('/v1/admin/expressions/{expression_id}', { params: expressionPath(id), body })),
  deleteExpression: async (id: string) => requireOk(await content.DELETE('/v1/admin/expressions/{expression_id}', { params: expressionPath(id) })),
  attachAudio: async ({ id, file, speaker }: { id: string; file: File; speaker?: string }) => {
    const source_key = await uploadAudio(file, 'content_audio_src');
    return requireData(await content.POST('/v1/admin/expressions/{expression_id}/audio', { params: expressionPath(id), body: { source_key, speaker_label: speaker } }));
  },
  reviewAudio: async ({ id, status }: { id: string; status: 'approved' | 'rejected' }) => requireData(await content.PATCH('/v1/admin/audio/{audio_id}', { params: { path: { audio_id: id } }, body: { status } })),
  replaceOrthography: async (items: Schema['OrthographyVariant'][]) => requireData(await content.PUT('/v1/admin/orthography-variants', { body: { items } })),
  import: async ({ body, dryRun }: { body: ImportDocument; dryRun: boolean }) => requireData(await content.POST('/v1/admin/import', { params: { query: { dry_run: dryRun } }, body })),
  export: async (courseId: string) => requireData(await content.GET('/v1/admin/export', { params: { query: { course_id: courseId } } })),
};
