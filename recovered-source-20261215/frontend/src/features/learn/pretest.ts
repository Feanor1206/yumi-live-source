import type { components as Content } from '@/api/generated/content';

type BundleConcept = Content['schemas']['BundleConcept'];
type Lang = Content['schemas']['Lang'];

export const minPretestItems = 3;
export const maxPretestItems = 5;

export type PretestChoice = {
  id: string;
  text: string;
  lang: Lang | 'en';
};

export type PretestQuestion = {
  conceptId: string;
  prompt: string;
  promptLang: Lang;
  correctChoiceId: string;
  correctText: string;
  answerLang: Lang | 'en';
  audioUrl?: string;
  choices: PretestChoice[];
};

export type PretestAnswerRecord = {
  conceptId: string;
  choiceId: string;
  correct: boolean;
};

export type PretestState = {
  questions: PretestQuestion[];
  index: number;
  answers: PretestAnswerRecord[];
  lastAnswer: PretestAnswerRecord | null;
  complete: boolean;
};

export type PretestSummary = {
  correct: number;
  total: number;
  missedConceptIds: string[];
};

type ExtractedVocab = {
  conceptId: string;
  prompt: string;
  promptLang: Lang;
  meaning: string;
  answerLang: Lang | 'en';
  audioUrl?: string;
};

function normalizeKey(text: string): string {
  return text.normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' ');
}

function extractVocabItem(concept: BundleConcept, targetLang: Lang, locale?: string): ExtractedVocab | null {
  const primaries = concept.expressions.filter((expression) => expression.is_primary);
  const target = primaries.find((expression) => expression.lang === targetLang) ?? primaries[0];
  if (!target?.text.trim()) return null;

  const translation = primaries.find((expression) => expression.expression_id !== target.expression_id);
  const preferEnglish = locale === 'en' && target.lang === 'bi' && !!concept.gloss_en?.trim();
  const meaningText = preferEnglish
    ? concept.gloss_en?.trim() ?? ''
    : translation?.text.trim() || concept.gloss_en?.trim() || '';

  if (!meaningText) return null;

  const answerLang: Lang | 'en' = preferEnglish
    ? 'en'
    : translation
      ? translation.lang
      : 'en';

  const audioUrl = target.audio[0]?.url ?? translation?.audio[0]?.url;
  return {
    conceptId: concept.concept_id,
    prompt: target.text.trim(),
    promptLang: target.lang,
    meaning: meaningText,
    answerLang,
    audioUrl,
  };
}

export function buildPretestQuestions(
  vocabulary: readonly BundleConcept[],
  targetLang: Lang,
  options: { maxItems?: number; seed?: number; locale?: string } = {},
): PretestQuestion[] {
  const { maxItems = maxPretestItems, seed = 0, locale } = options;
  const seenMeanings = new Set<string>();
  const items: ExtractedVocab[] = [];

  for (const concept of vocabulary) {
    const extracted = extractVocabItem(concept, targetLang, locale);
    if (!extracted) continue;
    const key = normalizeKey(extracted.meaning);
    if (seenMeanings.has(key)) continue;
    seenMeanings.add(key);
    items.push(extracted);
  }

  if (items.length < minPretestItems) return [];

  const limit = Math.max(minPretestItems, Math.min(maxItems, items.length));
  const choiceCount = Math.min(4, items.length);
  const selected = items.slice(0, limit);

  return selected.map((item, questionIndex) => {
    const distractorPool = items.filter((candidate) => candidate.conceptId !== item.conceptId);
    const startOffset = distractorPool.length ? Math.abs(seed + questionIndex) % distractorPool.length : 0;
    const rotatedPool = [...distractorPool.slice(startOffset), ...distractorPool.slice(0, startOffset)];
    const distractors = rotatedPool.slice(0, choiceCount - 1);

    const rawChoices: PretestChoice[] = [
      { id: item.conceptId, text: item.meaning, lang: item.answerLang },
      ...distractors.map((candidate) => ({
        id: candidate.conceptId,
        text: candidate.meaning,
        lang: candidate.answerLang,
      })),
    ];

    const slot = Math.abs(seed + questionIndex * 3 + 1) % rawChoices.length;
    const choices = [...rawChoices.slice(slot), ...rawChoices.slice(0, slot)];

    return {
      conceptId: item.conceptId,
      prompt: item.prompt,
      promptLang: item.promptLang,
      correctChoiceId: item.conceptId,
      correctText: item.meaning,
      answerLang: item.answerLang,
      audioUrl: item.audioUrl,
      choices,
    };
  });
}

export function createPretestState(questions: readonly PretestQuestion[]): PretestState {
  return {
    questions: [...questions],
    index: 0,
    answers: [],
    lastAnswer: null,
    complete: questions.length === 0,
  };
}

export function submitPretestChoice(state: PretestState, choiceId: string): PretestState {
  if (state.complete || state.lastAnswer !== null) return state;
  const current = state.questions[state.index];
  if (!current) return { ...state, complete: true };

  const record: PretestAnswerRecord = {
    conceptId: current.conceptId,
    choiceId,
    correct: choiceId === current.correctChoiceId,
  };

  return {
    ...state,
    answers: [...state.answers, record],
    lastAnswer: record,
  };
}

export function advancePretest(state: PretestState): PretestState {
  if (state.complete) return state;
  const nextIndex = state.index + 1;
  const done = nextIndex >= state.questions.length;
  return {
    ...state,
    index: done ? state.questions.length : nextIndex,
    lastAnswer: null,
    complete: done,
  };
}

export function summarizePretest(state: PretestState): PretestSummary {
  const correct = state.answers.filter((entry) => entry.correct).length;
  const missedConceptIds = state.answers.filter((entry) => !entry.correct).map((entry) => entry.conceptId);
  return {
    correct,
    total: state.questions.length,
    missedConceptIds,
  };
}
