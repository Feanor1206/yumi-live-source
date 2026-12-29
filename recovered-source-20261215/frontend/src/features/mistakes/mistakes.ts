import type { AnswerResult, Exercise, ResponseValue } from '@/player/store';
import { correctionsFor, type Correction } from '@/player/corrections';

export type MistakeCategory = 'diacritics' | 'wordOrder' | 'wordChoice' | 'spelling' | 'pronunciation' | 'other';

export type Mistake = {
  sessionId: string;
  exerciseId: string;
  category: MistakeCategory;
  type: Exercise['type'];
  verdict: 'almost' | 'incorrect';
  recordedAt: number;
  promptLang: Exercise['prompt_lang'];
  answerLang: Exercise['answer_lang'];
  corrections: Correction[];
};

function words(text: string) {
  return text.normalize('NFC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
}

function isReordered(answer: string, expected: string) {
  const given = words(answer);
  const correct = words(expected);
  return given.length > 1 && given.length === correct.length
    && given.join(' ') !== correct.join(' ')
    && given.sort().join(' ') === correct.sort().join(' ');
}

function categoryFor(exercise: Exercise, result: AnswerResult, response?: ResponseValue): MistakeCategory {
  switch (result.feedback?.code) {
    case 'WRONG_DIACRITICS': return 'diacritics';
    case 'TYPO': return 'spelling';
    case 'PRONUNCIATION_CLOSE':
    case 'PRONUNCIATION_FAR': return 'pronunciation';
  }
  if (exercise.type === 'match_pairs' || exercise.type === 'multiple_choice') return 'wordChoice';
  if (exercise.type === 'speak') return 'pronunciation';

  const expected = result.correct_answer?.text;
  const typed = result.diff?.filter(({ op }) => op !== 'insert').map(({ text }) => text).join('');
  const tiles = response?.tile_ids?.map((id) => exercise.tiles?.find(({ tile_id }) => tile_id === id)?.text).join(' ');
  const answer = typed ?? response?.text ?? tiles;
  return expected && answer && isReordered(answer, expected) ? 'wordOrder' : 'other';
}

export function createMistake(
  sessionId: string,
  exercise: Exercise,
  result: AnswerResult,
  recordedAt: number,
  response?: ResponseValue,
): Mistake | null {
  if (result.verdict !== 'incorrect' && result.verdict !== 'almost') return null;
  return {
    sessionId, exerciseId: exercise.exercise_id, category: categoryFor(exercise, result, response),
    type: exercise.type, verdict: result.verdict, recordedAt,
    promptLang: exercise.prompt_lang, answerLang: exercise.answer_lang,
    corrections: correctionsFor(exercise, result, response),
  };
}

type ReviewCard = Correction & Pick<Mistake, 'type' | 'promptLang' | 'answerLang'>;

export function weeklyMistakeRound(entries: Mistake[], now: number) {
  const groups = new Map<MistakeCategory, { count: number; cards: Map<string, ReviewCard> }>();
  const cutoff = now - 7 * 86_400_000;
  for (const entry of entries) {
    if (entry.recordedAt < cutoff || entry.recordedAt > now) continue;
    const cards = entry.corrections.flatMap(({ cue, answer, audioUrl }) => {
      if (entry.type === 'speak') cue = undefined;
      return cue || audioUrl ? [{ cue, answer, audioUrl, type: entry.type,
        promptLang: entry.promptLang, answerLang: entry.answerLang }] : [];
    });
    if (!cards.length) continue;
    const group = groups.get(entry.category) ?? { count: 0, cards: new Map<string, ReviewCard>() };
    group.count++;
    for (const card of cards) {
      const key = JSON.stringify([card.cue, card.answer, card.audioUrl, card.promptLang, card.answerLang]);
      if (!group.cards.has(key)) group.cards.set(key, card);
    }
    groups.set(entry.category, group);
  }

  const [top] = [...groups].sort(([, a], [, b]) => b.count - a.count);
  return top ? { category: top[0], cards: [...top[1].cards.values()].slice(0, 5) } : null;
}
