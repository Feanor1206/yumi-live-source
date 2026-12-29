import { http, HttpResponse } from 'msw';
import type { components, operations } from '@/api/generated/contribution';
import { mockConcepts, mockId } from './data';
import { adminRoles, api, authHandler, paginate, problem, readJson, reviewerRoles } from './http';
import { mockAudioUrl } from './speech';

type Schema = components['schemas'];
type Category = Schema['ContributionType'];
type Entry = Schema['Contribution'];
type Profile = Schema['ContributorProfile'];
type Prompt = Schema['PromptView'];
type Submit = operations['submitContribution']['requestBody']['content']['application/json'];
type Vote = operations['voteContribution']['requestBody']['content']['application/json'];
type Job = Schema['ExportJob'];
type State = { consent: Record<string, Schema['MyConsent']>; entries: (Entry & { owner: string })[]; votes: string[] };

const consent: Schema['ConsentDocument'] = {
  version: 'mock',
  licenses: { text: 'CC-BY-4.0', audio: 'CC-BY-4.0' },
  text_markdown: {
    vi: 'Bản thử giao diện đồng ý tham gia. Hãy dùng dữ liệu mẫu trong môi trường này.',
    en: 'This is a consent screen demo. Use sample data in this environment.',
  },
};
const storeKey = 'bislama.mock.contribution';
const memory: State = { consent: {}, entries: [], votes: [] };
const prompts: Prompt[] = mockConcepts.flatMap((concept) => concept.expressions.filter((item) => item.is_primary)
  .map((item) => ({ prompt_id: item.expression_id, text: item.text, lang: item.lang })));
const jobs = new Map<string, Job>();

function load(): State {
  try { return JSON.parse(sessionStorage.getItem(storeKey) ?? 'null') ?? memory; } catch { return memory; }
}

function save(state: State) {
  Object.assign(memory, state);
  try { sessionStorage.setItem(storeKey, JSON.stringify(state)); } catch { /* Mock state remains in this tab. */ }
}

const getConsent = (state: State, id: string): Schema['MyConsent'] => state.consent[id]
  ?? { accepted_version: null, accepted_at: null, current_version: consent.version, profile: {} };

function publicEntry(entry: Entry & { owner: string }): Entry {
  const item = { ...entry } as Entry & { owner?: string };
  delete item.owner;
  return item;
}

export const contributionHandlers = [
  http.get(api('contribution', '/v1/consent/current'), () => HttpResponse.json(consent)),
  http.get(api('contribution', '/v1/me/consent'), ({ request }) => authHandler((user) => HttpResponse.json(getConsent(load(), user.id)), request)),
  http.post(api('contribution', '/v1/me/consent'), ({ request }) => authHandler(async (user) => {
    const input = await readJson<operations['giveConsent']['requestBody']['content']['application/json']>(request);
    if (input.version !== consent.version || !input.accept) return problem(422, 'VALIDATION_FAILED');
    const state = load();
    const result = { accepted_version: consent.version, accepted_at: new Date().toISOString(), current_version: consent.version, profile: input.profile };
    state.consent[user.id] = result;
    save(state);
    return HttpResponse.json(result);
  }, request)),
  http.delete(api('contribution', '/v1/me/consent'), ({ request }) => authHandler((user) => {
    const state = load();
    delete state.consent[user.id];
    for (const entry of state.entries.filter((item) => item.owner === user.id)) entry.status = 'discarded';
    save(state);
    return new HttpResponse(null, { status: 204 });
  }, request)),
  http.put(api('contribution', '/v1/me/contributor-profile'), ({ request }) => authHandler(async (user) => {
    const state = load();
    if (!getConsent(state, user.id).accepted_version) return problem(403, 'CONSENT_REQUIRED');
    const profile = await readJson<Profile>(request);
    state.consent[user.id] = { ...getConsent(state, user.id), profile };
    save(state);
    return HttpResponse.json(profile);
  }, request)),
  http.get(api('contribution', '/v1/tasks/next'), ({ request }) => authHandler((user) => {
    const state = load();
    const accepted = getConsent(state, user.id);
    if (!accepted.accepted_version) return problem(403, 'CONSENT_REQUIRED');
    const query = new URL(request.url).searchParams;
    const type = query.get('type') as Category | null;
    if (type === 'validate') {
      const entry = state.entries.find((item) => item.status === 'pending' && item.owner !== user.id && !state.votes.includes(`${item.id}/${user.id}`));
      return entry ? HttpResponse.json({ type, contribution: publicEntry(entry) }) : new HttpResponse(null, { status: 204 });
    }
    const target = accepted.profile.l1_language;
    if (type === 'translate' && target !== 'bi' && target !== 'vi') return problem(403, 'L1_REQUIRED');
    if (type !== 'translate' && type !== 'record') return problem(422, 'VALIDATION_FAILED');
    const recordingLanguage = query.get('lang') ?? target;
    const prompt = prompts.find((item) => (type === 'record' ? item.lang === recordingLanguage : item.lang !== target) && !state.entries.some((entry) => (
      entry.owner === user.id && entry.type === type && entry.prompt.prompt_id === item.prompt_id
    )));
    const task = { type, prompt, target_lang: type === 'translate' ? target : undefined };
    return prompt ? HttpResponse.json(task) : new HttpResponse(null, { status: 204 });
  }, request)),
  http.post(api('contribution', '/v1/contributions'), ({ request }) => authHandler(async (user) => {
    const state = load();
    if (!getConsent(state, user.id).accepted_version) return problem(403, 'CONSENT_REQUIRED');
    const input = await readJson<Submit>(request);
    const prompt = prompts.find((item) => item.prompt_id === input.prompt_id);
    const audio_url = input.audio_key ? mockAudioUrl(input.audio_key) : undefined;
    if (!prompt || (input.type === 'translate' ? !input.text?.trim() || input.text.trim() === prompt.text : !audio_url)) return problem(422, 'VALIDATION_FAILED');
    const entry = {
      id: mockId(), type: input.type, lang: input.lang, prompt, status: 'pending' as const,
      owner: user.id, text: input.text, audio_url, created_at: new Date().toISOString(), score: 0,
    };
    state.entries.unshift(entry);
    save(state);
    return HttpResponse.json(publicEntry(entry), { status: 201 });
  }, request)),
  http.post(api('contribution', '/v1/contributions/:contribution_id/votes'), ({ request, params }) => authHandler(async (user) => {
    const state = load();
    if (!getConsent(state, user.id).accepted_version) return problem(403, 'CONSENT_REQUIRED');
    const entry = state.entries.find((item) => item.id === params.contribution_id);
    const key = `${params.contribution_id}/${user.id}`;
    if (!entry) return problem(404, 'NOT_FOUND');
    if (entry.owner === user.id) return problem(403, 'OWN_CONTRIBUTION');
    if (entry.status !== 'pending') return problem(409, 'NOT_PENDING');
    if (state.votes.includes(key)) return problem(409, 'ALREADY_VOTED');
    const { vote } = await readJson<Vote>(request);
    const weight = user.roles.some((role) => role !== 'learner') ? 1 : 0.5;
    entry.score = (entry.score ?? 0) + (vote === 'up' ? weight : -weight);
    if (entry.score <= -1.5) entry.status = 'rejected';
    state.votes.push(key);
    save(state);
    return HttpResponse.json({ contribution_id: entry.id, status: entry.status, score: entry.score });
  }, request)),
  http.get(api('contribution', '/v1/me/contributions'), ({ request }) => authHandler((user) => {
    const status = new URL(request.url).searchParams.get('status');
    return HttpResponse.json(paginate(request, load().entries.filter((item) => item.owner === user.id && (!status || item.status === status)).map(publicEntry)));
  }, request)),
  http.get(api('contribution', '/v1/stats'), () => {
    const items = load().entries.filter(({ status }) => status === 'accepted');
    const translations_accepted = { bi: 0, vi: 0 };
    const recorded_minutes_accepted = { bi: 0, vi: 0 };
    for (const item of items) {
      if (item.type === 'translate') translations_accepted[item.lang]++;
      else recorded_minutes_accepted[item.lang] += (item.duration_ms ?? 0) / 60_000;
    }
    return HttpResponse.json({ translations_accepted, recorded_minutes_accepted, contributors: new Set(items.map(({ owner }) => owner)).size });
  }),
  http.get(api('contribution', '/v1/review/queue'), ({ request }) => authHandler(() => (
    HttpResponse.json(paginate(request, load().entries.filter(({ status }) => status === 'pending').map(publicEntry)))
  ), request, reviewerRoles)),
  http.post(api('contribution', '/v1/review/:contribution_id/decision'), ({ request, params }) => authHandler(async () => {
    const state = load();
    const entry = state.entries.find((item) => item.id === params.contribution_id);
    if (!entry) return problem(404, 'NOT_FOUND');
    if (entry.status !== 'pending') return problem(409, 'NOT_PENDING');
    const input = await readJson<operations['decideContribution']['requestBody']['content']['application/json']>(request);
    entry.status = input.decision === 'accept' ? 'accepted' : 'rejected';
    entry.decided_at = new Date().toISOString();
    save(state);
    return HttpResponse.json(publicEntry(entry));
  }, request, reviewerRoles)),
  http.post(api('contribution', '/v1/admin/prompts/import'), ({ request }) => authHandler(async () => {
    const list = (await readJson<operations['importPrompts']['requestBody']['content']['application/json']>(request)).prompts;
    let inserted = 0;
    for (const item of list) {
      if (prompts.some(({ lang, text }) => lang === item.lang && text === item.text)) continue;
      prompts.push({ ...item, prompt_id: mockId() });
      inserted++;
    }
    return HttpResponse.json({ inserted, duplicates: list.length - inserted });
  }, request, adminRoles)),
  http.post(api('contribution', '/v1/admin/exports'), ({ request }) => authHandler(() => {
    const job: Job = { id: mockId(), status: 'queued', created_at: new Date().toISOString() };
    jobs.set(job.id, job);
    return HttpResponse.json(job, { status: 202 });
  }, request, adminRoles)),
  http.get(api('contribution', '/v1/admin/exports/:export_id'), ({ request, params }) => authHandler(() => {
    const job = jobs.get(String(params.export_id));
    return job ? HttpResponse.json({ ...job, status: 'done', finished_at: new Date().toISOString() }) : problem(404, 'NOT_FOUND');
  }, request, adminRoles)),
];
