import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import type { components } from '@/api/generated/session';
import { lessonStates } from '@/features/learn/unlocks';
import { mockConcepts, mockPaths } from './data';
import { handlers } from './handlers';
import { mockState, saveMockState } from './state';

type Session = components['schemas']['Session'];
type Summary = components['schemas']['SessionSummary'];
type Kind = Session['kind'];
const server = setupServer(...handlers);
const [path, other] = mockPaths;
const courseId = path.course.id;
const [first, second, nextUnit] = path.units.flatMap((unit) => unit.lessons);
let token = '';

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());
beforeEach(async () => {
  saveMockState({ activeUser: null, accounts: [], sessions: [] });
  await signUp('one');
});

async function call<T>(url: string, status: number, body?: object): Promise<T> {
  const response = await fetch('http://bislama.example.test/api/' + url, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
    body: body ? JSON.stringify(body) : undefined,
  });
  expect(response.status, url).toBe(status);
  return response.json();
}

async function signUp(name: string) {
  const auth = await call<{ access_token: string }>('identity/v1/auth/register', 201, {
    email: name + '@example.test', display_name: name, password: 'synthetic-test-only',
    timezone: 'Pacific/Efate', ui_lang: 'vi',
  });
  token = auth.access_token;
}

function start(kind: Kind, lessonId?: string, course = courseId) {
  return call<Session>('session/v1/sessions', 201, {
    kind, lesson_id: lessonId, course_id: course, client_tz: 'Pacific/Efate',
  });
}

async function rejected(kind: Kind, lessonId: string | undefined, status: number, code: string) {
  const n = mockState().sessions.length;
  const problem = await call<{ code: string }>('session/v1/sessions', status, {
    kind, lesson_id: lessonId, course_id: courseId, client_tz: 'Pacific/Efate',
  });
  expect(problem.code).toBe(code);
  expect(mockState().sessions).toHaveLength(n);
}

async function answer(session: Session, from = 0, until = session.exercises.length, wrong = false) {
  for (const row of session.exercises.slice(from, until)) {
    const concept = mockConcepts.find((c) => c.concept_id === row.concept_ids[0]);
    const text = concept?.expressions.find((e) => e.is_primary && e.lang === row.answer_lang)?.text;
    const choice = row.choices?.find((item) => wrong ? item.text !== text : item.text === text);
    const result = await call<{ verdict: string }>('session/v1/sessions/' + session.session_id + '/answers', 200, {
      exercise_id: row.exercise_id, response: choice ? { choice_id: choice.choice_id } : { text: wrong ? '---' : text },
      response_ms: 2000, hints_used: 0,
    });
    expect(result.verdict).toBe(wrong ? 'incorrect' : 'correct');
  }
}

const complete = (session: Session) =>
  call<Summary>('session/v1/sessions/' + session.session_id + '/complete', 200, {});
const stats = (course = courseId) =>
  call<{ learned: number; due_now: number }>('learner/v1/me/stats?course_id=' + course, 200);
const completions = async (course = courseId) => (await call<{
  items: { lesson_id: string; times_completed: number }[];
}>('progress/v1/me/courses/' + course + '/completions', 200)).items;
const concepts = (session: Session) => [...new Set(session.exercises.flatMap((q) => q.concept_ids))];

it('rejects direct starts of locked items without creating a session', async () => {
  await rejected('lesson', undefined, 422, 'VALIDATION_FAILED');
  await rejected('lesson', other.units[0].lessons[0].id, 404, 'NOT_FOUND');
  await rejected('lesson', second.id, 422, 'VALIDATION_FAILED');
  await rejected('lesson', nextUnit.id, 422, 'VALIDATION_FAILED');
  expect((await start('lesson', first.id)).lesson_id).toBe(first.id);
  await rejected('lesson', second.id, 422, 'VALIDATION_FAILED');
});

it('never bootstraps weak practice or due review from a fresh course', async () => {
  expect(await stats()).toMatchObject({ learned: 0, due_now: 0 });
  for (const kind of ['practice', 'review'] as const) {
    await rejected(kind, undefined, 409, 'NOTHING_TO_REVIEW');
    await rejected(kind, second.id, 409, 'NOTHING_TO_REVIEW');
  }
});

it('distinguishes a graded word from a completed lesson and ignores injected lesson IDs', async () => {
  const lesson = await start('lesson', first.id);
  expect((await stats()).learned).toBe(0);
  await answer(lesson, 0, 1);
  expect(await stats()).toMatchObject({ learned: 1, due_now: 0 });
  await rejected('review', second.id, 409, 'NOTHING_TO_REVIEW');
  const practice = await start('practice', second.id);
  expect(practice.lesson_id).toBeNull();
  expect(concepts(practice)).toEqual(lesson.exercises[0].concept_ids);
  await answer(practice);
  expect((await complete(practice)).lesson_id).toBeNull();

  await answer(lesson, 1, 2);
  const review = await start('review', nextUnit.id);
  expect(review.lesson_id).toBeNull();
  expect(concepts(review)).toEqual(lesson.exercises[1].concept_ids);
  await answer(review);
  expect((await complete(review)).lesson_id).toBeNull();
  // Legacy browser storage could contain a non-lesson with a forged lesson ID.
  const old = mockState();
  const invalid = old.sessions.find((s) => s.session.kind === 'practice')!;
  invalid.session.lesson_id = first.id;
  invalid.summary!.lesson_id = first.id;
  saveMockState(old);
  expect(await completions()).toEqual([]);
  await rejected('lesson', second.id, 422, 'VALIDATION_FAILED');
});

it('opens the next lesson only on completion, crosses units, and isolates learners and courses', async () => {
  const lesson = await start('lesson', first.id);
  const threshold = Math.ceil(lesson.exercises.length * .8);
  await answer(lesson, 0, threshold - 1);
  const error = await call<{ code: string }>('session/v1/sessions/' + lesson.session_id + '/complete', 409, {});
  expect(error.code).toBe('NOT_ENOUGH_ANSWERS');
  expect(await completions()).toEqual([]);
  await rejected('lesson', second.id, 422, 'VALIDATION_FAILED');

  await answer(lesson, threshold - 1, threshold);
  expect(await complete(lesson)).toEqual(await complete(lesson));
  const done = await completions();
  expect(done).toEqual([expect.objectContaining({ lesson_id: first.id, times_completed: 1 })]);
  expect([...lessonStates(path.units, done.map((r) => r.lesson_id)).values()]).toEqual(['done', 'available', 'locked']);
  expect((await stats()).learned).toBe(first.concept_count);
  expect(await completions(other.course.id)).toEqual([]);
  expect((await stats(other.course.id)).learned).toBe(0);
  await rejected('lesson', nextUnit.id, 422, 'VALIDATION_FAILED');
  await start('lesson', first.id); // replay remains available
  const another = await start('lesson', second.id);
  await answer(another, 0, another.exercises.length, true);
  expect((await complete(another)).accuracy).toBe(0);
  expect((await start('lesson', nextUnit.id)).lesson_id).toBe(nextUnit.id);
  const weakest = await call<{ items: { concept_id: string }[] }>(
    'learner/v1/me/words?course_id=' + courseId + '&sort=weakest', 200,
  );
  const practice = await start('practice');
  expect(concepts(practice)).toEqual(weakest.items.map(({ concept_id }) => concept_id));
  expect(concepts(practice)).toContain(another.exercises[0].concept_ids[0]);
  await signUp('two');
  expect(await completions()).toEqual([]);
  expect((await stats()).learned).toBe(0);
  await rejected('lesson', second.id, 422, 'VALIDATION_FAILED');
  await rejected('practice', undefined, 409, 'NOTHING_TO_REVIEW');
});
