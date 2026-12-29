import { compoundDeck, type CompoundEntry } from './compound-deck';
import { shuffle } from './shuffle';

export type CompoundQuestion = {
  entry: CompoundEntry;
  options: { text: CompoundEntry['meaning']; correct: boolean }[];
};

export type CompoundRound = {
  questions: CompoundQuestion[];
  index: number;
  choice: number | null;
  score: number;
};

export function startCompoundRound(): CompoundRound {
  const questions = compoundDeck.map((entry) => ({
    entry,
    options: shuffle([
      { text: entry.meaning, correct: true },
      ...entry.distractors.map((text) => ({ text, correct: false })),
    ]),
  }));
  return { questions, index: 0, choice: null, score: 0 };
}

export function gradeCompound(round: CompoundRound, index: number): CompoundRound {
  const option = round.questions[round.index]?.options[index];
  if (!option || round.choice !== null) return round;
  return { ...round, choice: index, score: round.score + Number(option.correct) };
}

export function advanceCompound(round: CompoundRound): CompoundRound {
  if (round.choice === null) return round;
  return { ...round, index: round.index + 1, choice: null };
}
