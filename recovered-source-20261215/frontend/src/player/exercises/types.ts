import type { AnswerResult, Exercise, ResponseValue } from '@/player/store';

export type ExerciseProps = {
  exercise: Exercise;
  answer: ResponseValue | null;
  disabled: boolean;
  feedback?: AnswerResult | null;
  onAnswer: (value: ResponseValue | null) => void;
};
