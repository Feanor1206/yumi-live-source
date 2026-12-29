import dynamic from 'next/dynamic';
import type { Exercise } from '@/player/store';
import type { ComponentType } from 'react';
import type { ExerciseProps } from './types';

const loadChoice = () => import('./multiple-choice').then((module) => module.MultipleChoice);
const loadMatch = () => import('./match-pairs').then((module) => module.MatchPairs);
const loadBank = () => import('./word-bank').then((module) => module.WordBank);
const loadTyping = () => import('./translate-typing').then((module) => module.TranslateTyping);
const loadListen = () => import('./listen-type').then((module) => module.ListenType);
const loadSpeak = () => import('./speak').then((module) => module.Speak);

export const exercises: Record<Exercise['type'], ComponentType<ExerciseProps>> = {
  multiple_choice: dynamic(loadChoice),
  match_pairs: dynamic(loadMatch),
  word_bank: dynamic(loadBank),
  translate_typing: dynamic(loadTyping),
  listen_type: dynamic(loadListen),
  speak: dynamic(loadSpeak),
};

const loaders = {
  multiple_choice: loadChoice, match_pairs: loadMatch, word_bank: loadBank,
  translate_typing: loadTyping, listen_type: loadListen, speak: loadSpeak,
};

export function prefetchExerciseTypes(items: Exercise[]) {
  const types = new Set(items.map((item) => item.type));
  return Promise.allSettled([...types].map((type) => loaders[type]()));
}
