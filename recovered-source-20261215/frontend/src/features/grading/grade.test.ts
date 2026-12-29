import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  collectAcceptedAnswers,
  defaultOrthographyVariants,
  diffChars,
  gradeAnswer,
  isWordOrderSwap,
  levenshtein,
  normalize,
  stripDiacritics,
  typoBudget,
  type GradeExerciseType,
  type GradeFeedbackCode,
  type GradeLang,
  type GradeVerdict,
  type OrthographyVariant,
} from './grade';

type GradingFixture = {
  orthography_variants: OrthographyVariant[];
  cases: Array<{
    id: string;
    lang: GradeLang;
    exercise_type: GradeExerciseType;
    answer: string;
    accepted: string[];
    expected: {
      verdict: GradeVerdict;
      code: GradeFeedbackCode;
      grade: 1 | 2 | 3;
    };
    note?: string;
  }>;
};

const fixture: GradingFixture = JSON.parse(
  readFileSync(new URL('../../../../contracts/fixtures/grading-cases.json', import.meta.url), 'utf8'),
);

const sampleImport: { orthography_variants: OrthographyVariant[] } = JSON.parse(
  readFileSync(new URL('../../../../contracts/fixtures/sample-import.json', import.meta.url), 'utf8'),
);

describe('contracts/fixtures/grading-cases.json parity', () => {
  it('loads all canonical grading vectors', () => {
    expect(fixture.cases.length).toBeGreaterThanOrEqual(20);
  });

  for (const vector of fixture.cases) {
    it(`matches vector ${vector.id}`, () => {
      const result = gradeAnswer({
        answer: vector.answer,
        accepted: vector.accepted,
        lang: vector.lang,
        exerciseType: vector.exercise_type,
        orthographyVariants: fixture.orthography_variants,
      });

      expect(result.verdict).toBe(vector.expected.verdict);
      expect(result.code).toBe(vector.expected.code);
      expect(result.grade).toBe(vector.expected.grade);
    });
  }
});

describe('grading helpers', () => {
  it('matches fixture spellings and ignores punctuation and quotes', () => {
    expect(defaultOrthographyVariants).toEqual(sampleImport.orthography_variants);
    expect(defaultOrthographyVariants).toEqual(fixture.orthography_variants);
    expect(normalize('  “Tangkyu” — blo yu! ', 'bi')).toBe('tankyu blong yu');
    expect(normalize('’nhà’', 'vi')).toBe("'nhà'");
    expect(stripDiacritics('Đồ ăn, nước uống')).toBe('Do an, nuoc uong');
  });

  it('computes typo budgets, Levenshtein distances, and word-order swaps accurately', () => {
    expect(typoBudget('mi')).toBe(0);
    expect(typoBudget('wota')).toBe(1);
    expect(typoBudget('pikinini')).toBe(1);
    expect(typoBudget('mi wantem dring wota')).toBe(2);
    expect(levenshtein('pikinini', 'pikinnini')).toBe(1);
    expect(isWordOrderSwap('mi kakae wantem', 'mi wantem kakae')).toBe(true);
    expect(isWordOrderSwap('mi wantem kakae', 'mi wantem kakae')).toBe(false);
    expect(isWordOrderSwap('halo', 'halo')).toBe(false);

    const swapped = gradeAnswer({
      answer: 'mi kakae wantem',
      accepted: ['mi wantem kakae'],
      lang: 'bi',
      exerciseType: 'word_bank',
    });
    expect(swapped.verdict).toBe('incorrect');
    expect(swapped.isWordOrderSwap).toBe(true);
  });

  it('produces minimal coalesced character diffs for UI feedback', () => {
    expect(diffChars('wta', 'wota')).toEqual([
      { kind: 'equal', text: 'w' },
      { kind: 'ins', text: 'o' },
      { kind: 'equal', text: 'ta' },
    ]);
    expect(diffChars('nhá', 'nhà')).toEqual([
      { kind: 'equal', text: 'nh' },
      { kind: 'del', text: 'á' },
      { kind: 'ins', text: 'à' },
    ]);
    expect(diffChars('halo', 'halo')).toEqual([{ kind: 'equal', text: 'halo' }]);
  });

  it('collects all expressions and accepted_variants for a target language', () => {
    const accepted = collectAcceptedAnswers({
      expressions: [
        { expression_id: '1', lang: 'bi', text: 'tankyu tumas', is_primary: true, accepted_variants: ['tangkyu tumas'], audio: [] },
        { expression_id: '2', lang: 'vi', text: 'cảm ơn nhiều', is_primary: true, accepted_variants: [], audio: [] },
        { expression_id: '3', lang: 'vi', text: 'cám ơn nhiều', is_primary: false, accepted_variants: ['cảm ơn nhiều'], audio: [] },
      ],
    }, 'vi');
    expect(accepted).toEqual(['cảm ơn nhiều', 'cám ơn nhiều']);
  });
});
