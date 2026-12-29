import type { AnswerResult, Exercise, ResponseValue } from './store';

export type Correction = { cue?: string; answer: string; audioUrl?: string };

export function correctionsFor(exercise: Exercise, result: AnswerResult, response?: ResponseValue): Correction[] {
  const correct = result.correct_answer;
  if (exercise.type === 'match_pairs') {
    return (correct?.pairs ?? []).flatMap((pair) => {
      if (response?.pairs?.some(({ left_id, right_id }) => left_id === pair.left_id && right_id === pair.right_id)) return [];
      const cue = exercise.left_items?.find(({ item_id }) => item_id === pair.left_id)?.text;
      const answer = exercise.right_items?.find(({ item_id }) => item_id === pair.right_id)?.text;
      return cue && answer ? [{ cue, answer }] : [];
    });
  }

  const answer = correct?.text ?? exercise.choices?.find(({ choice_id }) => choice_id === correct?.choice_id)?.text;
  const audio = exercise.prompt?.audio_url;
  const audioUrl = audio && /^\/media\/content-audio\/[a-z0-9_./-]+$/i.test(audio)
    && !audio.split('/').includes('..') ? audio : undefined;
  return answer ? [{ cue: exercise.prompt?.text, answer, audioUrl }] : [];
}
