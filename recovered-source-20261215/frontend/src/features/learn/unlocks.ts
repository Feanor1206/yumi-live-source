import type { components } from '@/api/generated/content';
import type { operations } from '@/api/generated/progress';

type Units = components['schemas']['CoursePath']['units'];
type Status = 'done' | 'available' | 'locked';
type Completion = operations['getMyCompletions']['responses'][200]['content']['application/json']['items'][number];

export function completedLessonIds(rows: readonly Pick<Completion, 'lesson_id' | 'times_completed'>[]): Set<string> {
  const ids = new Set<string>();
  for (const row of rows) {
    if (typeof row?.lesson_id === 'string' && row.lesson_id.trim() &&
        Number.isSafeInteger(row.times_completed) && row.times_completed > 0) {
      ids.add(row.lesson_id);
    }
  }
  return ids;
}

export function lessonStates(units: Units, completedIds: Iterable<string>): Map<string, Status> {
  const completed = new Set(completedIds);
  const states = new Map<string, Status>();
  const lessons = [...units].sort((a, b) => a.position - b.position)
    .flatMap((unit) => [...unit.lessons].sort((a, b) => a.position - b.position));
  // A new or reordered lesson can leave a gap in older progress. Keep completed
  // lessons replayable, but only the first unfinished lesson can be started anew.
  let canStart = true;
  for (const { id } of lessons) {
    if (completed.has(id)) {
      states.set(id, 'done');
    } else {
      states.set(id, canStart ? 'available' : 'locked');
      canStart = false;
    }
  }
  return states;
}

export function unitProgress(unit: Units[number], states: ReadonlyMap<string, Status>) {
  const done = unit.lessons.filter(({ id }) => states.get(id) === 'done').length;
  const total = unit.lessons.length;
  const nextLessonId = [...unit.lessons].sort((a, b) => a.position - b.position)
    .find(({ id }) => states.get(id) === 'available')?.id;
  return { done, total, locked: done === 0 && !nextLessonId, allDone: total > 0 && done === total, nextLessonId };
}
