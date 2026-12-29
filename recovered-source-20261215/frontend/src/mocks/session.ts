import { http, HttpResponse } from 'msw';
import type { components as Identity } from '@/api/generated/identity';
import type { components as Session } from '@/api/generated/session';
import { completedLessonIds, lessonStates } from '@/features/learn/unlocks';
import { mockConcepts, mockId, mockLessons, mockPaths } from './data';
import { api, authHandler, normal, problem, readJson } from './http';
import { courseCompletions, learnedWords, weakestFirst } from './progress';
import { saveMockState, type MockSession, type MockState } from './state';

type User = Identity['schemas']['User'];
type Exercise = Session['schemas']['Exercise'];
type AnswerResult = Session['schemas']['AnswerResult'];
type SessionSummary = Session['schemas']['SessionSummary'];

type Course = (typeof mockPaths)[number]['course'];
type Prompt = { concept: (typeof mockConcepts)[number]; type: 'multiple_choice' | 'translate_typing' };

function practicePrompts(state: MockState, userId: string, courseId: string, dueOnly: boolean): Prompt[] {
  const now = Date.now();
  const eligible = learnedWords(state, userId, courseId).map((word) => ({
    ...word,
    skills: word.skills.filter((s) => !dueOnly || Date.parse(s.due) <= now),
  })).filter((word) => word.skills.length > 0);

  return eligible.sort(weakestFirst).slice(0, 15).flatMap<Prompt>((word) => {
    const concept = mockConcepts.find((item) => item.concept_id === word.concept_id);
    if (!concept) return [];
    const weakest = word.skills.reduce((a, b) => a.retrievability <= b.retrievability ? a : b);
    return [{ concept, type: weakest.skill === 'produce' ? 'translate_typing' : 'multiple_choice' }];
  });
}

function buildSession(user: User, input: Session['schemas']['StartSessionRequest'], course: Course,
  prompts: Prompt[]): MockSession | undefined {
  const accepted: Record<string, string> = {};
  const exercises: Exercise[] = [];
  for (const { concept, type } of prompts) {
    const choosing = type === 'multiple_choice';
    const promptLang = choosing ? course.target_lang : course.learner_lang;
    const answerLang = choosing ? course.learner_lang : course.target_lang;
    const prompt = concept.expressions.find((entry) => entry.lang === promptLang && entry.is_primary);
    const answer = concept.expressions.find((entry) => entry.lang === answerLang && entry.is_primary);
    if (!prompt || !answer) continue;
    const exerciseId = `exercise-${exercises.length + 1}`;
    const available = [...new Set(mockConcepts.flatMap((item) => item.expressions.filter((entry) => entry.lang === answerLang && entry.is_primary).map((entry) => entry.text)))];
    const alternatives = available.filter((text) => text !== answer.text).slice(0, 3);
    const texts = [answer.text, ...alternatives];
    const offset = exercises.length % texts.length;
    const choices = choosing ? [...texts.slice(offset), ...texts.slice(0, offset)].map((text, index) => ({ text, choice_id: String(index + 1) })) : undefined;
    accepted[exerciseId] = answer.text;
    exercises.push({
      exercise_id: exerciseId, type, skill: choosing ? 'recognize' : 'produce', concept_ids: [concept.concept_id],
      prompt_lang: promptLang, answer_lang: answerLang, prompt: { text: prompt.text }, choices, requeued: false,
    });
  }
  if (!exercises.length) return;
  return {
    owner: user.id,
    accepted,
    session: {
      session_id: mockId(),
      kind: input.kind,
      course_id: course.id,
      lesson_id: input.kind === 'lesson' ? input.lesson_id : null,
      status: 'active',
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 24 * 3_600_000).toISOString(),
      exercises,
      results: [],
    },
  };
}

export const sessionHandlers = [
  http.post(api('session', '/v1/sessions'), ({ request }) => authHandler(async (user, state) => {
    const body = await readJson<Session['schemas']['StartSessionRequest']>(request);
    const path = mockPaths.find((item) => item.course.id === body.course_id);
    if (!path) return problem(404, 'NOT_FOUND');
    let prompts: Prompt[];
    if (body.kind === 'lesson') {
      if (!body.lesson_id) return problem(422, 'VALIDATION_FAILED');
      const lesson = mockLessons.get(body.lesson_id);
      if (!lesson || lesson.course_id !== path.course.id) return problem(404, 'NOT_FOUND');
      // Demo-only defense for direct starts. The production API still relies on the UI for this gate.
      const rows = courseCompletions(state, user.id, path.course.id);
      const status = lessonStates(path.units, completedLessonIds(rows)).get(lesson.id);
      if (status !== 'available' && status !== 'done') {
        return problem(422, 'VALIDATION_FAILED', [{ field: 'lesson_id', message: 'Complete earlier lessons first.' }]);
      }
      prompts = (['multiple_choice', 'translate_typing'] as const).flatMap((type) =>
        lesson.vocabulary.map((concept) => ({ concept, type })));
    } else if (body.kind === 'review' || body.kind === 'practice') {
      prompts = practicePrompts(state, user.id, path.course.id, body.kind === 'review');
    } else {
      return problem(422, 'VALIDATION_FAILED');
    }
    const entry = buildSession(user, body, path.course, prompts);
    if (!entry) return body.kind === 'lesson' ? problem(404, 'NOT_FOUND') : problem(409, 'NOTHING_TO_REVIEW');
    state.sessions.push(entry);
    saveMockState(state);
    return HttpResponse.json(entry.session, { status: 201 });
  }, request)),
  http.get(api('session', '/v1/sessions/:session_id'), ({ params, request }) => authHandler((user, state) => {
    const entry = state.sessions.find((item) => item.owner === user.id && item.session.session_id === params.session_id);
    return entry ? HttpResponse.json(entry.session) : problem(404, 'NOT_FOUND');
  }, request)),
  http.post(api('session', '/v1/sessions/:session_id/answers'), ({ params, request }) => authHandler(async (user, state) => {
    const entry = state.sessions.find((item) => item.owner === user.id && item.session.session_id === params.session_id);
    if (!entry) return problem(404, 'NOT_FOUND');
    if (entry.session.status === 'completed') return problem(409, 'SESSION_COMPLETED');
    const body = await readJson<Session['schemas']['SubmitAnswerRequest']>(request);
    const answered = entry.session.results.find((item) => item.exercise_id === body.exercise_id);
    if (answered) return HttpResponse.json(answered);
    const exercise = entry.session.exercises.find((item) => !entry.session.results.some((answer) => answer.exercise_id === item.exercise_id));
    if (exercise?.exercise_id !== body.exercise_id) return problem(409, 'CONFLICT');
    const accepted = entry.accepted[body.exercise_id];
    const answer = body.response.text ?? exercise.choices?.find((choice) => choice.choice_id === body.response.choice_id)?.text ?? '';
    const correct = normal(answer) === normal(accepted);
    const requeued = !correct && !exercise.requeued ? { ...exercise, exercise_id: `${exercise.exercise_id}-retry`, requeued: true } : null;
    if (requeued) {
      entry.session.exercises.push(requeued);
      entry.accepted[requeued.exercise_id] = accepted;
    }
    const result: AnswerResult = {
      exercise_id: body.exercise_id,
      verdict: correct ? 'correct' : 'incorrect',
      grade: correct ? 3 : 1,
      correct_answer: { text: accepted, choice_id: exercise.choices?.find((choice) => choice.text === accepted)?.choice_id },
      requeued_exercise: requeued,
      progress: { answered: entry.session.results.length + 1, total: entry.session.exercises.length },
    };
    entry.session.results.push(result);
    saveMockState(state);
    return HttpResponse.json(result);
  }, request)),
  http.post(api('session', '/v1/sessions/:session_id/complete'), ({ params, request }) => authHandler((user, state) => {
    const entry = state.sessions.find((item) => item.owner === user.id && item.session.session_id === params.session_id);
    if (!entry) return problem(404, 'NOT_FOUND');
    if (entry.summary) return HttpResponse.json(entry.summary);
    const results = entry.session.results;
    const original = new Set(entry.session.exercises.filter((item) => !item.requeued).map((item) => item.exercise_id));
    const answered = new Set(results.filter((item) => original.has(item.exercise_id)).map((item) => item.exercise_id));
    if (!original.size || answered.size < Math.ceil(original.size * 0.8)) return problem(409, 'NOT_ENOUGH_ANSWERS');
    const correct = results.filter((result) => result.verdict === 'correct').length;
    const perfect = results.every((result) => result.verdict !== 'incorrect');
    const summary: SessionSummary = {
      session_id: entry.session.session_id,
      kind: entry.session.kind,
      course_id: entry.session.course_id,
      lesson_id: entry.session.lesson_id,
      correct,
      almost: 0,
      incorrect: results.length - correct,
      skipped: 0,
      accuracy: correct / results.length,
      total_answered: results.length,
      perfect,
      duration_ms: Date.now() - Date.parse(entry.session.created_at),
      xp_preview: entry.session.kind === 'lesson' ? (perfect ? 15 : 10) : Math.min(10, 5 + Math.floor(correct / 3)),
      completed_at: new Date().toISOString(),
    };
    entry.session.status = 'completed';
    entry.summary = summary;
    saveMockState(state);
    return HttpResponse.json(summary);
  }, request)),
];
