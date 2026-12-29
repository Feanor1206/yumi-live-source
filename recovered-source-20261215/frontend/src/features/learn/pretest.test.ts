import { describe, expect, it } from 'vitest';
import { getStarterConcepts } from '@/features/content/samples';
import {
  advancePretest,
  buildPretestQuestions,
  createPretestState,
  minPretestItems,
  submitPretestChoice,
  summarizePretest,
} from './pretest';

describe('lesson pretest warm-up engine', () => {
  const starter = getStarterConcepts();

  it('returns an empty list when fewer than 3 unique vocabulary items exist', () => {
    expect(buildPretestQuestions(starter.slice(0, minPretestItems - 1), 'bi')).toEqual([]);
  });

  it('draws every choice from the current lesson', () => {
    const lessonVocab = starter.slice(0, 4);
    const questions = buildPretestQuestions(lessonVocab, 'bi', { locale: 'vi' });
    expect(questions).toHaveLength(4);

    const allowedMeanings = new Set(
      lessonVocab.map((concept) => concept.expressions.find((expr) => expr.lang === 'vi' && expr.is_primary)?.text),
    );
    for (const question of questions) {
      expect(question.promptLang).toBe('bi');
      expect(question.answerLang).toBe('vi');
      expect(question.choices).toHaveLength(4);
      expect(question.choices.some((choice) => choice.id === question.correctChoiceId)).toBe(true);
      for (const choice of question.choices) {
        expect(allowedMeanings.has(choice.text)).toBe(true);
      }
    }
  });

  it('supports English gloss cues when locale is en and targetLang is bi', () => {
    const questions = buildPretestQuestions(starter.slice(0, 3), 'bi', { locale: 'en' });
    expect(questions).toHaveLength(3);
    expect(questions[0]?.answerLang).toBe('en');
    expect(questions[0]?.choices).toHaveLength(3);
  });

  it('runs a full submit -> advance -> summary flow and ignores duplicate submits', () => {
    const questions = buildPretestQuestions(starter.slice(0, 3), 'bi', { locale: 'vi' });
    let state = createPretestState(questions);
    expect(state.complete).toBe(false);

    // Question 1: correct
    state = submitPretestChoice(state, questions[0].correctChoiceId);
    expect(state.lastAnswer?.correct).toBe(true);
    // Ignore another submit while the learner is reading the feedback.
    const unchanged = submitPretestChoice(state, 'other');
    expect(unchanged).toBe(state);
    state = advancePretest(state);

    // Question 2: incorrect
    const wrongChoice = questions[1].choices.find((choice) => choice.id !== questions[1].correctChoiceId);
    expect(wrongChoice).toBeDefined();
    state = submitPretestChoice(state, wrongChoice?.id ?? '');
    expect(state.lastAnswer?.correct).toBe(false);
    state = advancePretest(state);

    // Question 3: correct
    state = submitPretestChoice(state, questions[2].correctChoiceId);
    state = advancePretest(state);

    expect(state.complete).toBe(true);
    expect(summarizePretest(state)).toEqual({
      correct: 2,
      total: 3,
      missedConceptIds: [questions[1].conceptId],
    });
  });
});
