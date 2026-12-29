import { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CoursePath } from './hooks';
import { captureLessonStart, recordLessonFinish, takeLessonMilestone } from './lesson-milestone';

const user = { id: 'a', active_course_id: 'course' };
const session = {
  session_id: 's1', lesson_id: 'first', course_id: 'course', status: 'active', kind: 'lesson',
} as const;
const completedAt = '2026-12-13T13:00:00.000Z';
const summary = { ...session, completed_at: completedAt };
const row = { lesson_id: 'first', times_completed: 1, last_completed_at: completedAt };
const path: CoursePath = {
  version: 1,
  course: { id: 'course', title: {}, learner_lang: 'vi', target_lang: 'bi', status: 'published', slug: 'example' },
  units: ['first', 'second', 'third'].map((id, i) => ({
    id: 'unit-' + i, title: {}, position: i,
    lessons: [{ id, title: {}, position: 1, concept_count: 3, has_tip: false }],
  })).reverse(),
};

function fixture(rows: typeof row[] = []) {
  const cache = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  cache.setQueryData(['courses', 'course', 'path'], path);
  cache.setQueryData(['progress', 'completions', 'course'], rows);
  return cache;
}

function finish(cache: QueryClient) {
  const start = captureLessonStart(cache, user, session);
  recordLessonFinish(cache, start, summary);
}

afterEach(() => vi.restoreAllMocks());

describe('one-shot course milestone', () => {
  it('waits for a matching first completion, then consumes once without modifying gates', () => {
    const cache = fixture();
    finish(cache);
    expect(takeLessonMilestone(cache, user, path, [])).toBeNull();
    expect(takeLessonMilestone(cache, user, path, [{ ...row, times_completed: 0 }])).toBeNull();
    expect(takeLessonMilestone(cache, user, path, [row])).toEqual({ lesson: 'first', next: 'second' });
    expect(takeLessonMilestone(cache, user, path, [row])).toBeNull();
    expect(cache.getQueryData(['progress', 'completions', 'course'])).toEqual([]);
    expect(cache.isFetching()).toBe(0);
  });

  it('does not infer transitions from a mount, reload, abandoned session or evicted snapshot', () => {
    const cache = fixture();
    expect(takeLessonMilestone(cache, user, path, [row])).toBeNull();
    captureLessonStart(cache, user, session);
    expect(takeLessonMilestone(cache, user, path, [row])).toBeNull();
    finish(cache);
    expect(takeLessonMilestone(fixture([row]), user, path, [row])).toBeNull();
    cache.removeQueries({ queryKey: ['progress'] });
    finish(cache);
    expect(takeLessonMilestone(cache, user, path, [row])).toBeNull();
    expect(cache.isFetching()).toBe(0);
  });

  it('does not play for a replay, skipped lesson, gap, already complete session or stale summary', () => {
    expect(captureLessonStart(fixture([row]), user, session)).toBeNull();
    expect(captureLessonStart(fixture(), user, { ...session, lesson_id: 'third' })).toBeNull();
    expect(captureLessonStart(fixture([{ ...row, lesson_id: 'second' }]), user, session)).toBeNull();
    expect(captureLessonStart(fixture(), user, { ...session, status: 'completed' })).toBeNull();
    const cache = fixture();
    recordLessonFinish(cache, captureLessonStart(cache, user, session), { ...summary, session_id: 'other' });
    expect(takeLessonMilestone(cache, user, path, [row])).toBeNull();
  });

  it.each(['review', 'practice'] as const)('ignores %s and clears any unspent prior celebration', (kind) => {
    const cache = fixture();
    finish(cache);
    const other = captureLessonStart(cache, user, { ...session, kind, lesson_id: null });
    expect(other).toBeNull();
    recordLessonFinish(cache, other, { ...summary, kind, lesson_id: null });
    expect(takeLessonMilestone(cache, user, path, [row])).toBeNull();
  });

  it.each([
    { ...row, times_completed: 2 },
    { ...row, last_completed_at: 'invalid' },
    { ...row, last_completed_at: '2026-12-13T12:59:59.000Z' },
    { ...row, last_completed_at: '2026-12-13T13:00:01.000Z' },
  ])('fails closed for mismatched progress %j', (receipt) => {
    const cache = fixture();
    finish(cache);
    expect(takeLessonMilestone(cache, user, path, [receipt])).toBeNull();
    expect(takeLessonMilestone(cache, user, path, [row])).toBeNull();
  });

  it('discards account/course switches, late reads, and advances that are no longer adjacent', () => {
    const cache = fixture();
    for (const actor of [{ ...user, id: 'b' }, { ...user, active_course_id: 'other' }]) {
      finish(cache);
      expect(takeLessonMilestone(cache, actor, path, [row])).toBeNull();
      expect(takeLessonMilestone(cache, user, path, [row])).toBeNull();
    }
    finish(cache);
    expect(takeLessonMilestone(cache, user, path, [row, { ...row, lesson_id: 'second' }])).toBeNull();
    finish(cache);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 120_000);
    expect(takeLessonMilestone(cache, user, path, [row])).toBeNull();
  });

  it('stamps the last lesson without inventing another destination', () => {
    const previous = [row, { ...row, lesson_id: 'second' }];
    const cache = fixture(previous);
    const start = captureLessonStart(cache, user, { ...session, lesson_id: 'third' });
    recordLessonFinish(cache, start, { ...summary, lesson_id: 'third' });
    expect(takeLessonMilestone(cache, user, path, [...previous, { ...row, lesson_id: 'third' }]))
      .toEqual({ lesson: 'third', next: null });
  });
});
