import { describe, expect, it } from 'vitest';
import type { AnswerResult, Exercise } from '@/player/store';
import { createMistake, weeklyMistakeRound, type Mistake } from './mistakes';

const now = Date.UTC(2026, 11, 3);
const day = 86_400_000;

const translation = {
  exercise_id: 'translation',
  type: 'translate_typing',
  skill: 'produce',
  prompt: { text: 'Halo' },
  prompt_lang: 'bi',
  answer_lang: 'vi',
  concept_ids: ['greeting'],
  requeued: false,
} satisfies Exercise;

function grade(overrides: Partial<AnswerResult> = {}): AnswerResult {
  return {
    exercise_id: translation.exercise_id,
    verdict: 'incorrect',
    grade: 1,
    progress: { answered: 1, total: 4 },
    correct_answer: { text: 'Xin chào' },
    ...overrides,
  };
}

describe('the mistake notebook', () => {
  it('keeps the server correction for a near miss without saving typed text or transcripts', () => {
    const entry = createMistake('session', translation, grade({
      verdict: 'almost',
      feedback: { code: 'WRONG_DIACRITICS' },
      diff: [{ op: 'delete', text: 'xin chao' }, { op: 'insert', text: 'Xin chào' }],
      pronunciation: { transcript: 'private transcript', score: 0.7 },
    }), now);
    expect(entry).toMatchObject({
      sessionId: 'session', exerciseId: 'translation', category: 'diacritics', verdict: 'almost',
      corrections: [{ cue: 'Halo', answer: 'Xin chào' }],
    });
    expect(JSON.stringify(entry)).not.toMatch(/xin chao|private transcript/);
    expect(createMistake('session', translation, grade({ verdict: 'correct' }), now)).toBeNull();
    expect(createMistake('session', translation, grade({ verdict: 'skipped', grade: null }), now)).toBeNull();
  });

  it('recognizes rearranged words from the grading diff and from submitted tiles', () => {
    const result = grade({ diff: [{ op: 'delete', text: 'Chào xin' }, { op: 'insert', text: 'Xin chào' }] });
    expect(createMistake('session', translation, result, now)?.category).toBe('wordOrder');
    expect(createMistake('session', translation, grade(), now, { text: 'Xin cảm ơn' })?.category).toBe('other');
    const tiles: Exercise = { ...translation, type: 'word_bank', tiles: [{ tile_id: '1', text: 'Xin' }, { tile_id: '2', text: 'chào' }] };
    expect(createMistake('session', tiles, grade(), now, { tile_ids: ['2', '1'] })?.category).toBe('wordOrder');
  });

  it('reviews only the missed pair when the submitted matches are available', () => {
    const match: Exercise = {
      ...translation,
      type: 'match_pairs',
      left_items: [{ item_id: 'hello', text: 'Halo' }, { item_id: 'thanks', text: 'Tankyu' }],
      right_items: [{ item_id: 'hello-vi', text: 'Xin chào' }, { item_id: 'thanks-vi', text: 'Cảm ơn' }],
    };
    const result = grade({ correct_answer: { pairs: [
      { left_id: 'hello', right_id: 'hello-vi' },
      { left_id: 'thanks', right_id: 'thanks-vi' },
    ] } });
    const submitted = { pairs: [{ left_id: 'hello', right_id: 'hello-vi' }] };
    expect(createMistake('session', match, result, now, submitted)).toMatchObject({
      category: 'wordChoice', corrections: [{ cue: 'Tankyu', answer: 'Cảm ơn' }],
    });
  });

  it('replays unique corrections from the most frequent reviewable category in the past seven days', () => {
    const base = createMistake('session', translation, grade({ feedback: { code: 'WRONG_DIACRITICS' } }), now)!;
    const entries: Mistake[] = [
      base,
      { ...base, exerciseId: 'duplicate' },
      { ...base, exerciseId: 'thanks', corrections: [{ cue: 'Tankyu', answer: 'Cảm ơn' }] },
      { ...base, exerciseId: 'other', category: 'spelling' },
      { ...base, exerciseId: 'old', recordedAt: now - 8 * day, corrections: [{ cue: 'Old prompt', answer: 'Old correction' }] },
      { ...base, exerciseId: 'no-content', category: 'pronunciation', corrections: [] },
    ];
    expect(weeklyMistakeRound(entries, now)).toMatchObject({
      category: 'diacritics',
      cards: [{ cue: 'Halo', answer: 'Xin chào' }, { cue: 'Tankyu', answer: 'Cảm ơn' }],
    });
    expect(weeklyMistakeRound(entries, now + 8 * day)).toBeNull();
  });
});
