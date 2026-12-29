import { http, HttpResponse } from 'msw';
import type { components as Identity } from '@/api/generated/identity';
import { adminHandlers } from './admin';
import { contributionHandlers } from './contributions';
import { mockConcepts, mockId, mockLessons, mockPaths } from './data';
import { api, authHandler, currentUser, normal, problem, readJson, token } from './http';
import { progressHandlers } from './progress';
import { sessionHandlers } from './session';
import { speechHandlers } from './speech';
import { mockState, saveMockState, verifier } from './state';

type User = Identity['schemas']['User'];

const demoLearnerEmail = 'user@bislama.example.test';

function isLoopback(request: Request) {
  return ['127.0.0.1', 'localhost'].includes(new URL(request.url).hostname);
}

function authTokens(user: User, status = 200) {
  const tokens: Identity['schemas']['AuthTokens'] = {
    access_token: token(user.id),
    token_type: 'Bearer',
    expires_in: 900,
    user,
  };
  return HttpResponse.json(tokens, { status });
}

export const handlers = [
  ...adminHandlers,
  ...contributionHandlers,
  ...speechHandlers,
  ...progressHandlers,
  ...sessionHandlers,
  http.post(api('identity', '/v1/auth/register'), async ({ request }) => {
    const body = await readJson<Identity['schemas']['RegisterRequest']>(request);
    const state = mockState();
    const email = body.email?.trim().toLowerCase();
    const displayName = body.display_name?.trim();
    if (!email || (body.password?.length ?? 0) < 8 || (body.password?.length ?? 0) > 128 || !displayName || displayName.length > 40) {
      return problem(422, 'VALIDATION_FAILED');
    }
    if (email === 'editor@bislama.example.test' || (isLoopback(request) && email === demoLearnerEmail) || state.accounts.some((account) => account.user.email === email)) {
      return problem(409, 'EMAIL_TAKEN');
    }
    const user: User = {
      id: mockId(), email, display_name: displayName, roles: ['learner'], ui_lang: body.ui_lang,
      timezone: body.timezone, daily_goal_xp: 20, active_course_id: null, created_at: new Date().toISOString(),
    };
    state.accounts.push({ user, verifier: await verifier(user.id, body.password) });
    state.activeUser = user.id;
    saveMockState(state);
    return authTokens(user, 201);
  }),
  http.post(api('identity', '/v1/auth/login'), async ({ request }) => {
    const body = await readJson<{ email: string; password: string }>(request);
    const state = mockState();
    const identifier = body.email?.trim().toLowerCase();
    const demoLearner = isLoopback(request) && identifier === 'user';
    const email = demoLearner ? demoLearnerEmail : identifier;
    let account = state.accounts.find((item) => item.user.email === email);
    if (!account && demoLearner && body.password === 'password123') {
      const id = mockId();
      account = {
        user: {
          id, email: demoLearnerEmail, display_name: 'user', roles: ['learner'], ui_lang: 'vi', timezone: 'Asia/Ho_Chi_Minh',
          daily_goal_xp: 20, active_course_id: null, created_at: new Date().toISOString(),
        },
        verifier: await verifier(id, body.password),
      };
      state.accounts.push(account);
    }
    if (!account && email === 'editor@bislama.example.test' && body.password === 'bislama-demo-editor') {
      const id = mockId();
      account = {
        user: {
          id, email, display_name: 'Demo editor', roles: ['learner', 'admin'], ui_lang: 'vi', timezone: 'Asia/Ho_Chi_Minh',
          daily_goal_xp: 20, active_course_id: null, created_at: new Date().toISOString(),
        },
        verifier: await verifier(id, body.password),
      };
      state.accounts.push(account);
    }
    if (!account || account.verifier !== await verifier(account.user.id, body.password)) return problem(401, 'INVALID_CREDENTIALS');
    state.activeUser = account.user.id;
    saveMockState(state);
    return authTokens(account.user);
  }),
  http.post(api('identity', '/v1/auth/refresh'), () => {
    const user = currentUser(mockState());
    return user ? authTokens(user) : problem(401, 'INVALID_REFRESH_TOKEN');
  }),
  http.post(api('identity', '/v1/auth/logout'), () => {
    const state = mockState();
    state.activeUser = null;
    saveMockState(state);
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(api('identity', '/v1/me'), ({ request }) => authHandler((user) => HttpResponse.json(user), request)),
  http.patch(api('identity', '/v1/me'), ({ request }) => authHandler(async (user, state) => {
    const patch = await readJson<Identity['schemas']['UpdateProfileRequest']>(request);
    Object.assign(user, patch);
    saveMockState(state);
    return HttpResponse.json(user);
  }, request)),
  http.put(api('identity', '/v1/me/password'), ({ request }) => authHandler(async (user, state) => {
    const body = await readJson<{ current_password: string; new_password: string }>(request);
    const account = state.accounts.find(({ user: item }) => item.id === user.id);
    if (!account || account.verifier !== await verifier(user.id, body.current_password)) return problem(403, 'WRONG_PASSWORD');
    if (body.new_password.length < 8 || body.new_password.length > 128) return problem(422, 'VALIDATION_FAILED');
    account.verifier = await verifier(user.id, body.new_password);
    saveMockState(state);
    return new HttpResponse(null, { status: 204 });
  }, request)),
  http.get(api('content', '/v1/courses'), () => HttpResponse.json({ items: mockPaths.map(({ course }) => course) })),
  http.get(api('content', '/v1/courses/:course_id/path'), ({ params, request }) => authHandler(() => {
    const path = mockPaths.find(({ course }) => course.id === params.course_id);
    return path ? HttpResponse.json(path) : problem(404, 'NOT_FOUND');
  }, request)),
  http.get(api('content', '/v1/lessons/:lesson_id'), ({ params, request }) => authHandler(() => {
    const lesson = mockLessons.get(String(params.lesson_id));
    return lesson ? HttpResponse.json(lesson) : problem(404, 'NOT_FOUND');
  }, request)),
  http.get(api('content', '/v1/concepts'), ({ request }) => authHandler(() => {
    const ids = new Set(new URL(request.url).searchParams.get('ids')?.split(',') ?? []);
    return HttpResponse.json({ items: mockConcepts.filter((item) => ids.has(item.concept_id)) });
  }, request)),
  http.get(api('content', '/v1/dictionary'), ({ request }) => {
    const query = new URL(request.url).searchParams;
    const text = normal(query.get('q') ?? '');
    const language = query.get('lang');
    const rawLimit = Number(query.get('limit') ?? 20);
    const limit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(1, Math.trunc(rawLimit))) : 20;
    const comparison = (value: string) => normal(value).normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
    if (!text) return HttpResponse.json({ items: [] });
    return HttpResponse.json({
      items: mockConcepts.filter(({ expressions }) => expressions.some((expression) => (
        (!language || expression.lang === language)
        && [expression.text, ...expression.accepted_variants].some((candidate) => comparison(candidate).includes(comparison(text)))
      ))).slice(0, limit),
    });
  }),
];
