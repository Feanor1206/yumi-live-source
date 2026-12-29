import { http, HttpResponse } from 'msw';
import type { components as Learner } from '@/api/generated/learner-model';
import type { components as Progress } from '@/api/generated/progress';
import { api, authHandler, paginate } from './http';
import type { MockState } from './state';

type Skill = Learner['schemas']['Skill'];

type SkillSeed = {
  retrievability: number;
  stabilityDays: number;
  baseReps: number;
  baseLapses: number;
  dueOffsetDays: number;
};

type ConceptProfile = {
  recognize: SkillSeed;
  produce: SkillSeed;
  listen: SkillSeed;
};

const dayMs = 86_400_000;

const conceptProfiles: readonly ConceptProfile[] = [
  // Mature concept (produce stability >= 21d)
  {
    recognize: { retrievability: 0.96, stabilityDays: 28, baseReps: 3, baseLapses: 0, dueOffsetDays: 14 },
    produce: { retrievability: 0.91, stabilityDays: 24, baseReps: 3, baseLapses: 0, dueOffsetDays: 10 },
    listen: { retrievability: 0.88, stabilityDays: 18, baseReps: 2, baseLapses: 0, dueOffsetDays: 5 },
  },
  // Receptive–productive asymmetry gap (recognize >= 0.70, produce < 0.65, gap = 30pp)
  {
    recognize: { retrievability: 0.86, stabilityDays: 9, baseReps: 2, baseLapses: 0, dueOffsetDays: 0 },
    produce: { retrievability: 0.56, stabilityDays: 2.4, baseReps: 1, baseLapses: 0, dueOffsetDays: 0 },
    listen: { retrievability: 0.74, stabilityDays: 4.5, baseReps: 1, baseLapses: 0, dueOffsetDays: 0 },
  },
  // Leech + productive gap (lapses >= 2, low stability)
  {
    recognize: { retrievability: 0.82, stabilityDays: 6, baseReps: 2, baseLapses: 0, dueOffsetDays: 0 },
    produce: { retrievability: 0.48, stabilityDays: 1.8, baseReps: 3, baseLapses: 2, dueOffsetDays: 0 },
    listen: { retrievability: 0.68, stabilityDays: 3.2, baseReps: 1, baseLapses: 1, dueOffsetDays: 0 },
  },
  // Progressing concept
  {
    recognize: { retrievability: 0.89, stabilityDays: 12, baseReps: 2, baseLapses: 0, dueOffsetDays: 0 },
    produce: { retrievability: 0.76, stabilityDays: 7, baseReps: 2, baseLapses: 0, dueOffsetDays: 0 },
    listen: { retrievability: 0.8, stabilityDays: 6, baseReps: 1, baseLapses: 0, dueOffsetDays: 0 },
  },
];

function profileSeed(conceptIndex: number, skill: Skill): SkillSeed {
  const profile = conceptProfiles[conceptIndex % conceptProfiles.length] ?? conceptProfiles[0];
  return profile[skill];
}

function addDaysIso(isoTimestamp: string, days: number): string {
  const baseMs = Date.parse(isoTimestamp);
  if (!Number.isFinite(baseMs) || days === 0) return isoTimestamp;
  return new Date(baseMs + days * dayMs).toISOString();
}

export function learnedWords(state: MockState, owner: string, course: string) {
  const seen = new Map<string, Learner['schemas']['WordStrength']>();
  const conceptOrder = new Map<string, number>();

  for (const { owner: learnerId, session } of state.sessions) {
    if (learnerId !== owner || session.course_id !== course) continue;
    for (const result of session.results) {
      const exercise = session.exercises.find((item) => item.exercise_id === result.exercise_id);
      if (!exercise || result.grade === null) continue;
      for (const id of exercise.concept_ids) {
        let conceptIndex = conceptOrder.get(id);
        if (conceptIndex === undefined) {
          conceptIndex = conceptOrder.size;
          conceptOrder.set(id, conceptIndex);
        }

        const previousSkills = seen.get(id)?.skills ?? [];
        const existingSkill = previousSkills.find((item) => item.skill === exercise.skill);
        const seed = profileSeed(conceptIndex, exercise.skill);

        const isCorrect = result.verdict === 'correct';
        const isAlmost = result.verdict === 'almost';
        const isIncorrect = result.verdict === 'incorrect';

        const reps = existingSkill ? existingSkill.reps + 1 : Math.max(1, seed.baseReps);
        const lapses = (existingSkill ? existingSkill.lapses : seed.baseLapses) + (isIncorrect ? 1 : 0);

        let retrievability: number;
        let stabilityDays: number;
        let due: string;
        if (isCorrect) {
          if (lapses === 0) {
            retrievability = seed.retrievability;
            stabilityDays = seed.stabilityDays;
            due = addDaysIso(session.created_at, seed.dueOffsetDays);
          } else if (lapses === 1) {
            retrievability = Math.round(Math.min(seed.retrievability, 0.84) * 100) / 100;
            stabilityDays = Math.round(Math.max(4, seed.stabilityDays * 0.45) * 10) / 10;
            due = seed.dueOffsetDays > 0
              ? addDaysIso(session.created_at, Math.max(1, Math.round(seed.dueOffsetDays * 0.4)))
              : session.created_at;
          } else {
            retrievability = Math.min(seed.retrievability, 0.52);
            stabilityDays = Math.min(seed.stabilityDays, 1.8);
            due = session.created_at;
          }
        } else if (isAlmost) {
          retrievability = Math.min(seed.retrievability, 0.62);
          stabilityDays = Math.min(seed.stabilityDays, 2);
          due = session.created_at;
        } else {
          retrievability = 0.38;
          stabilityDays = Math.min(seed.stabilityDays, 1.2);
          due = session.created_at;
        }

        seen.set(id, {
          concept_id: id,
          last_review: session.created_at,
          skills: [
            ...previousSkills.filter((item) => item.skill !== exercise.skill),
            {
              skill: exercise.skill,
              retrievability,
              stability_days: stabilityDays,
              due,
              reps,
              lapses,
            },
          ],
        });
      }
    }
  }
  return [...seen.values()];
}

type Word = Learner['schemas']['WordStrength'];

export function weakestFirst(a: Word, b: Word) {
  const weakest = (word: Word) => Math.min(...word.skills.map((item) => item.retrievability));
  return weakest(a) - weakest(b) || a.concept_id.localeCompare(b.concept_id);
}

// Both the map projection and the demo start guard use the same confirmed lessons.
// Older mock sessions may have copied a lesson_id onto review/practice results.
export function courseCompletions(state: MockState, learner: string, course: string) {
  const items = new Map<string, { lesson_id: string; times_completed: number; best_accuracy: number; last_completed_at: string }>();
  const counted = new Set<string>();
  for (const { owner, session, summary } of state.sessions) {
    if (owner !== learner || session.status !== 'completed' || session.kind !== 'lesson' ||
        summary?.kind !== 'lesson' || !summary.lesson_id || session.lesson_id !== summary.lesson_id ||
        session.course_id !== course || summary.course_id !== course || summary.session_id !== session.session_id ||
        counted.has(session.session_id)) continue;
    counted.add(session.session_id);
    const previous = items.get(summary.lesson_id);
    items.set(summary.lesson_id, {
      lesson_id: summary.lesson_id,
      times_completed: (previous?.times_completed ?? 0) + 1,
      best_accuracy: Math.max(previous?.best_accuracy ?? 0, summary.accuracy),
      last_completed_at: previous && Date.parse(previous.last_completed_at) > Date.parse(summary.completed_at)
        ? previous.last_completed_at : summary.completed_at,
    });
  }
  return [...items.values()];
}

function isoWeek(date: Date) {
  const pivot = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  pivot.setUTCDate(pivot.getUTCDate() + 4 - (pivot.getUTCDay() || 7));
  const days = (Number(pivot) - Date.UTC(pivot.getUTCFullYear(), 0, 1)) / dayMs;
  return `${pivot.getUTCFullYear()}-W${String(Math.ceil((days + 1) / 7)).padStart(2, '0')}`;
}

export const progressHandlers = [
  http.get(api('progress', '/v1/me/summary'), ({ request }) => authHandler((user, state) => {
    const xp = state.sessions.filter((item) => item.owner === user.id).reduce((sum, item) => sum + (item.summary?.xp_preview ?? 0), 0);
    const summary: Progress['schemas']['ProgressSummary'] = {
      xp_total: xp, xp_today: xp, xp_week: xp, daily_goal_xp: user.daily_goal_xp, daily_goal_met: xp >= user.daily_goal_xp,
      streak_current: xp ? 1 : 0, streak_longest: xp ? 1 : 0, streak_extended_today: xp > 0,
      today: new Date().toISOString().slice(0, 10), timezone: user.timezone,
    };
    return HttpResponse.json(summary);
  }, request)),
  http.get(api('progress', '/v1/me/courses/:course_id/completions'), ({ params, request }) => authHandler((user, state) => {
    return HttpResponse.json({ items: courseCompletions(state, user.id, String(params.course_id)) });
  }, request)),
  http.get(api('progress', '/v1/me/history'), ({ request }) => authHandler((user, state) => {
    const rawDays = Number(new URL(request.url).searchParams.get('days') ?? 30);
    const days = Number.isFinite(rawDays) ? Math.min(365, Math.max(1, Math.trunc(rawDays))) : 30;
    const entries = state.sessions.filter((item) => item.owner === user.id);
    const items = Array.from({ length: days }, (_, index) => {
      const day = new Date(Date.now() - (days - index - 1) * dayMs).toISOString().slice(0, 10);
      const xp = entries.reduce((sum, { summary }) => sum + (summary?.completed_at.startsWith(day) ? summary.xp_preview : 0), 0);
      return { day, xp, goal_met: xp >= user.daily_goal_xp };
    });
    return HttpResponse.json({ items });
  }, request)),
  http.get(api('progress', '/v1/leaderboards/weekly'), ({ request }) => authHandler((user, state) => {
    const week = new URL(request.url).searchParams.get('week') || isoWeek(new Date());
    const entries = state.accounts.map(({ user: account }) => ({
      user_id: account.id,
      display_name: account.display_name,
      xp: state.sessions.filter(({ owner, summary }) => owner === account.id && summary && isoWeek(new Date(summary.completed_at)) === week)
        .reduce((sum, { summary }) => sum + (summary?.xp_preview ?? 0), 0),
    })).filter(({ xp }) => xp > 0).sort((left, right) => right.xp - left.xp).map((item, index) => ({ ...item, rank: index + 1 }));
    return HttpResponse.json({ week, items: entries, me: entries.find((item) => item.user_id === user.id) ?? null });
  }, request)),
  http.get(api('learner', '/v1/me/stats'), ({ request }) => authHandler((user, state) => {
    const courseId = new URL(request.url).searchParams.get('course_id') ?? '';
    const words = learnedWords(state, user.id, courseId);
    const learned = words.length;
    const nowMs = Date.now();
    const dueNow = words.filter((word) => word.skills.some((skill) => Date.parse(skill.due) <= nowMs)).length;
    const mature = words.filter((word) => word.skills.some((skill) => skill.skill === 'produce' && skill.stability_days >= 21)).length;

    const weekCutoff = nowMs - 7 * dayMs;
    const recentResults = state.sessions
      .filter(({ owner, session }) => owner === user.id && session.course_id === courseId && Date.parse(session.created_at) >= weekCutoff)
      .flatMap(({ session }) => session.results)
      .filter((result) => result.grade !== null);
    const reviews7d = recentResults.length;
    const passed7d = recentResults.filter((result) => result.grade !== null && result.grade >= 2).length;
    const retention7d = reviews7d > 0 ? Math.round((passed7d / reviews7d) * 100) / 100 : null;

    return HttpResponse.json({
      due_now: dueNow,
      due_today: dueNow,
      learned,
      mature,
      reviews_7d: reviews7d,
      retention_7d: retention7d,
    });
  }, request)),
  http.get(api('learner', '/v1/me/words'), ({ request }) => authHandler((user, state) => {
    const q = new URL(request.url).searchParams;
    const items = learnedWords(state, user.id, q.get('course_id') ?? '');
    const recent = q.get('sort') === 'recent';
    items.sort((left, right) => (
      recent
        ? right.last_review.localeCompare(left.last_review)
        : weakestFirst(left, right)
    ));
    return HttpResponse.json(paginate(request, items));
  }, request)),
];
