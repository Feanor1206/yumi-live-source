import type { components as Content } from '@/api/generated/content';

type BundleConcept = Content['schemas']['BundleConcept'];

export type GradeLang = 'bi' | 'vi';
export type GradeExerciseType = 'translate_typing' | 'listen_type' | 'word_bank';
export type GradeVerdict = 'correct' | 'almost' | 'incorrect';
export type GradeFeedbackCode = 'TYPO' | 'WRONG_DIACRITICS' | 'WRONG_ANSWER' | null;
export type FsrsGrade = 1 | 2 | 3;

export type OrthographyVariant = {
  lang: 'bi';
  variant: string;
  canonical: string;
};

export type DiffSegment = {
  kind: 'equal' | 'del' | 'ins';
  text: string;
};

export type GradeInput = {
  answer: string;
  accepted: readonly string[];
  lang: GradeLang;
  exerciseType?: GradeExerciseType;
  orthographyVariants?: readonly OrthographyVariant[];
};

export type GradeResult = {
  verdict: GradeVerdict;
  code: GradeFeedbackCode;
  grade: FsrsGrade;
  normalizedAnswer: string;
  matchedExpected: string;
  distance: number;
  isWordOrderSwap: boolean;
  diff: DiffSegment[];
};

const singleQuotePattern = /[\u2019\u2018\u02bc]/g;
const doubleQuotePattern = /[\u201c\u201d]/g;
const punctuationPattern = /[.,!?;:"()\u2026\u2013\u2014-]/g;
const whitespacePattern = /\s+/g;

export const defaultOrthographyVariants: readonly OrthographyVariant[] = [
  { lang: 'bi', variant: 'tangkyu', canonical: 'tankyu' },
  { lang: 'bi', variant: 'orait', canonical: 'oraet' },
  { lang: 'bi', variant: 'blo', canonical: 'blong' },
];

function buildOrthographyMap(variants: readonly OrthographyVariant[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const entry of variants) {
    if (entry.lang !== 'bi') continue;
    const key = entry.variant.normalize('NFC').toLowerCase().trim();
    const canonical = entry.canonical.normalize('NFC').toLowerCase().trim();
    if (key && canonical) map.set(key, canonical);
  }
  return map;
}

const defaultOrthographyMap = buildOrthographyMap(defaultOrthographyVariants);

export function stripDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFC');
}

export function normalize(
  input: string,
  lang: GradeLang,
  orthographyVariants: readonly OrthographyVariant[] = defaultOrthographyVariants,
): string {
  const cleaned = input
    .normalize('NFC')
    .toLowerCase()
    .replace(singleQuotePattern, "'")
    .replace(doubleQuotePattern, '"')
    .replace(punctuationPattern, ' ')
    .replace(whitespacePattern, ' ')
    .trim();

  if (lang !== 'bi' || !cleaned) return cleaned;

  const map = orthographyVariants === defaultOrthographyVariants
    ? defaultOrthographyMap
    : buildOrthographyMap(orthographyVariants);

  if (!map.size) return cleaned;
  return cleaned
    .split(' ')
    .map((token) => map.get(token) ?? token)
    .join(' ');
}

export function typoBudget(expectedNormalized: string): number {
  const length = Array.from(expectedNormalized).length;
  if (length < 4) return 0;
  if (length <= 9) return 1;
  return 2;
}

export function levenshtein(left: string, right: string): number {
  if (left === right) return 0;
  const a = Array.from(left);
  const b = Array.from(right);
  const rows = a.length;
  const cols = b.length;
  if (rows === 0) return cols;
  if (cols === 0) return rows;

  let prev = Array.from({ length: cols + 1 }, (_, index) => index);
  let curr = new Array<number>(cols + 1).fill(0);

  for (let i = 1; i <= rows; i += 1) {
    curr[0] = i;
    const leftChar = a[i - 1];
    for (let j = 1; j <= cols; j += 1) {
      const cost = leftChar === b[j - 1] ? 0 : 1;
      const deletion = (prev[j] ?? 0) + 1;
      const insertion = (curr[j - 1] ?? 0) + 1;
      const substitution = (prev[j - 1] ?? 0) + cost;
      curr[j] = Math.min(deletion, insertion, substitution);
    }
    const swap = prev;
    prev = curr;
    curr = swap;
  }

  return prev[cols] ?? 0;
}

export function isWordOrderSwap(answerNormalized: string, expectedNormalized: string): boolean {
  if (!answerNormalized || !expectedNormalized || answerNormalized === expectedNormalized) return false;
  const answerTokens = answerNormalized.split(' ').filter(Boolean);
  const expectedTokens = expectedNormalized.split(' ').filter(Boolean);
  if (answerTokens.length < 2 || answerTokens.length !== expectedTokens.length) return false;
  const sortedAnswer = [...answerTokens].sort();
  const sortedExpected = [...expectedTokens].sort();
  return sortedAnswer.every((token, index) => token === sortedExpected[index]);
}

export function diffChars(answer: string, expected: string): DiffSegment[] {
  const a = Array.from(answer);
  const b = Array.from(expected);
  const rows = a.length;
  const cols = b.length;

  const dp: number[][] = Array.from({ length: rows + 1 }, () => new Array<number>(cols + 1).fill(0));
  for (let i = 1; i <= rows; i += 1) {
    for (let j = 1; j <= cols; j += 1) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1] + 1
        : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }

  const reversed: DiffSegment[] = [];
  let i = rows;
  let j = cols;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
      reversed.push({ kind: 'equal', text: a[i - 1] });
      i -= 1;
      j -= 1;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      reversed.push({ kind: 'ins', text: b[j - 1] });
      j -= 1;
    } else {
      reversed.push({ kind: 'del', text: a[i - 1] });
      i -= 1;
    }
  }

  reversed.reverse();
  const merged: DiffSegment[] = [];
  for (const segment of reversed) {
    const previous = merged.at(-1);
    if (previous && previous.kind === segment.kind) {
      previous.text += segment.text;
    } else {
      merged.push({ ...segment });
    }
  }
  return merged;
}

export function collectAcceptedAnswers(concept: Pick<BundleConcept, 'expressions'>, lang: GradeLang): string[] {
  const collected: string[] = [];
  const seen = new Set<string>();
  const add = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    collected.push(trimmed);
  };

  for (const expression of concept.expressions) {
    if (expression.lang !== lang) continue;
    add(expression.text);
    for (const variant of expression.accepted_variants ?? []) {
      add(variant);
    }
  }

  return collected;
}

export function gradeAnswer({
  answer,
  accepted,
  lang,
  exerciseType = 'translate_typing',
  orthographyVariants = defaultOrthographyVariants,
}: GradeInput): GradeResult {
  const normalizedAnswer = normalize(answer, lang, orthographyVariants);
  const candidates = accepted.map((raw) => ({
    raw,
    normalized: normalize(raw, lang, orthographyVariants),
  }));

  const first = candidates[0];
  if (!first) {
    return {
      verdict: 'incorrect',
      code: 'WRONG_ANSWER',
      grade: 1,
      normalizedAnswer,
      matchedExpected: '',
      distance: Array.from(normalizedAnswer).length,
      isWordOrderSwap: false,
      diff: diffChars(normalizedAnswer, ''),
    };
  }

  const exact = candidates.find((candidate) => candidate.normalized === normalizedAnswer);
  if (exact) {
    return {
      verdict: 'correct',
      code: null,
      grade: 3,
      normalizedAnswer,
      matchedExpected: exact.raw,
      distance: 0,
      isWordOrderSwap: false,
      diff: diffChars(normalizedAnswer, exact.normalized),
    };
  }

  if (lang === 'vi') {
    const strippedAnswer = stripDiacritics(normalizedAnswer);
    const diacriticsMatch = candidates.find((candidate) => stripDiacritics(candidate.normalized) === strippedAnswer);
    if (diacriticsMatch) {
      return {
        verdict: 'almost',
        code: 'WRONG_DIACRITICS',
        grade: 2,
        normalizedAnswer,
        matchedExpected: diacriticsMatch.raw,
        distance: levenshtein(normalizedAnswer, diacriticsMatch.normalized),
        isWordOrderSwap: false,
        diff: diffChars(normalizedAnswer, diacriticsMatch.normalized),
      };
    }
  }

  if (lang === 'bi' && exerciseType !== 'word_bank') {
    let bestTypo: { raw: string; normalized: string; distance: number } | null = null;
    for (const candidate of candidates) {
      const budget = typoBudget(candidate.normalized);
      if (budget === 0) continue;
      const distance = levenshtein(normalizedAnswer, candidate.normalized);
      if (distance <= budget && (!bestTypo || distance < bestTypo.distance)) {
        bestTypo = { raw: candidate.raw, normalized: candidate.normalized, distance };
      }
    }
    if (bestTypo) {
      return {
        verdict: 'almost',
        code: 'TYPO',
        grade: 3,
        normalizedAnswer,
        matchedExpected: bestTypo.raw,
        distance: bestTypo.distance,
        isWordOrderSwap: false,
        diff: diffChars(normalizedAnswer, bestTypo.normalized),
      };
    }
  }

  const swapCandidate = candidates.find((candidate) => isWordOrderSwap(normalizedAnswer, candidate.normalized));
  if (swapCandidate) {
    return {
      verdict: 'incorrect',
      code: 'WRONG_ANSWER',
      grade: 1,
      normalizedAnswer,
      matchedExpected: swapCandidate.raw,
      distance: levenshtein(normalizedAnswer, swapCandidate.normalized),
      isWordOrderSwap: true,
      diff: diffChars(normalizedAnswer, swapCandidate.normalized),
    };
  }

  let closest = { raw: first.raw, normalized: first.normalized, distance: levenshtein(normalizedAnswer, first.normalized) };
  for (const candidate of candidates.slice(1)) {
    const distance = levenshtein(normalizedAnswer, candidate.normalized);
    if (distance < closest.distance) {
      closest = { raw: candidate.raw, normalized: candidate.normalized, distance };
    }
  }

  return {
    verdict: 'incorrect',
    code: 'WRONG_ANSWER',
    grade: 1,
    normalizedAnswer,
    matchedExpected: closest.raw,
    distance: closest.distance,
    isWordOrderSwap: false,
    diff: diffChars(normalizedAnswer, closest.normalized),
  };
}
