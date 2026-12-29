import type { components as Learner } from '@/api/generated/learner-model';

export type WordStrength = Learner['schemas']['WordStrength'];
export type Skill = Learner['schemas']['Skill'];
export type SkillStrength = WordStrength['skills'][number];

const MATURE_STABILITY_DAYS = 21;
const YOUNG_STABILITY_DAYS = 7;
const PRODUCTIVE_GAP_RECOGNIZE_MIN = 0.7;
const PRODUCTIVE_GAP_PRODUCE_MAX = 0.65;
const PRODUCTIVE_GAP_MIN_DELTA = 0.2;
const COACH_ASYMMETRY_MIN_DELTA = 0.15;
export const WEAK_SKILL_THRESHOLD = 0.6;
const LEECH_MIN_LAPSES = 2;
const LEECH_MIN_REPS = 2;
const LEECH_LOW_STABILITY_DAYS = 3;

export type MasteryFilter = 'all' | 'gap' | 'leech' | 'mnemonic' | 'mature';
export type MaturityTier = 'new' | 'learning' | 'young' | 'mature';

export type WordMastery = {
  conceptId: string;
  recognize: SkillStrength | null;
  produce: SkillStrength | null;
  listen: SkillStrength | null;
  recognizeRetrievability: number | null;
  produceRetrievability: number | null;
  listenRetrievability: number | null;
  productiveGap: number;
  hasProductiveGap: boolean;
  totalLapses: number;
  maxLapses: number;
  totalReps: number;
  isLeech: boolean;
  isMature: boolean;
  minRetrievability: number;
  minStabilityDays: number;
  maxStabilityDays: number;
  dueCount: number;
  isDue: boolean;
  maturityTier: MaturityTier;
};

export type MasterySummary = {
  total: number;
  gapCount: number;
  leechCount: number;
  matureCount: number;
  dueCount: number;
  meanRecognize: number | null;
  meanProduce: number | null;
  meanListen: number | null;
  asymmetryGap: number | null;
  hasSkillAsymmetry: boolean;
  weakestSkill: Skill | null;
  weakestSkillMean: number | null;
};

export type RecallPriority = 'default' | 'gap' | 'leech';

function findSkill(skills: readonly SkillStrength[], target: Skill): SkillStrength | null {
  return skills.find((entry) => entry.skill === target) ?? null;
}

function isSkillDue(skill: SkillStrength, nowMs: number): boolean {
  const dueMs = Date.parse(skill.due);
  return Number.isFinite(dueMs) && dueMs <= nowMs;
}

export function classifyWordMastery(word: WordStrength, now: number = Date.now()): WordMastery {
  const recognize = findSkill(word.skills, 'recognize');
  const produce = findSkill(word.skills, 'produce');
  const listen = findSkill(word.skills, 'listen');

  const recognizeRetrievability = recognize ? recognize.retrievability : null;
  const produceRetrievability = produce ? produce.retrievability : null;
  const listenRetrievability = listen ? listen.retrievability : null;

  const rawGap = recognize && produce ? recognize.retrievability - produce.retrievability : 0;
  const productiveGap = Math.max(0, rawGap);
  const hasProductiveGap = recognize !== null
    && produce !== null
    && (
      (recognize.retrievability >= PRODUCTIVE_GAP_RECOGNIZE_MIN && produce.retrievability < PRODUCTIVE_GAP_PRODUCE_MAX)
      || rawGap >= PRODUCTIVE_GAP_MIN_DELTA
    );

  const totalLapses = word.skills.reduce((sum, entry) => sum + entry.lapses, 0);
  const maxLapses = word.skills.reduce((max, entry) => Math.max(max, entry.lapses), 0);
  const totalReps = word.skills.reduce((sum, entry) => sum + entry.reps, 0);

  const isLeech = word.skills.some(
    (entry) => entry.lapses >= LEECH_MIN_LAPSES
      || (entry.reps >= LEECH_MIN_REPS && entry.stability_days < LEECH_LOW_STABILITY_DAYS),
  );

  const minRetrievability = word.skills.length
    ? Math.min(...word.skills.map((entry) => entry.retrievability))
    : 0;
  const minStabilityDays = word.skills.length
    ? Math.min(...word.skills.map((entry) => entry.stability_days))
    : 0;
  const maxStabilityDays = word.skills.length
    ? Math.max(...word.skills.map((entry) => entry.stability_days))
    : 0;

  // A word needs 21 days of production stability and at least seven days
  // in each other skill. Repeated lapses can still rule it out (domain.md §5).
  const isMature = !isLeech
    && (produce?.stability_days ?? 0) >= MATURE_STABILITY_DAYS
    && minStabilityDays >= YOUNG_STABILITY_DAYS;

  const dueCount = word.skills.filter((entry) => isSkillDue(entry, now)).length;
  const isDue = dueCount > 0;

  const maturityTier: MaturityTier = isMature
    ? 'mature'
    : minStabilityDays >= YOUNG_STABILITY_DAYS
      ? 'young'
      : totalReps > 0
        ? 'learning'
        : 'new';

  return {
    conceptId: word.concept_id,
    recognize,
    produce,
    listen,
    recognizeRetrievability,
    produceRetrievability,
    listenRetrievability,
    productiveGap,
    hasProductiveGap,
    totalLapses,
    maxLapses,
    totalReps,
    isLeech,
    isMature,
    minRetrievability,
    minStabilityDays,
    maxStabilityDays,
    dueCount,
    isDue,
    maturityTier,
  };
}

function average(values: readonly number[]): number | null {
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function summarizeMastery(words: readonly WordStrength[], now: number = Date.now()): MasterySummary {
  const classified = words.map((word) => classifyWordMastery(word, now));
  const recognizeValues: number[] = [];
  const produceValues: number[] = [];
  const listenValues: number[] = [];

  let gapCount = 0;
  let leechCount = 0;
  let matureCount = 0;
  let dueCount = 0;

  for (const item of classified) {
    if (item.hasProductiveGap) gapCount += 1;
    if (item.isLeech) leechCount += 1;
    if (item.isMature) matureCount += 1;
    if (item.isDue) dueCount += 1;
    if (item.recognizeRetrievability !== null) recognizeValues.push(item.recognizeRetrievability);
    if (item.produceRetrievability !== null) produceValues.push(item.produceRetrievability);
    if (item.listenRetrievability !== null) listenValues.push(item.listenRetrievability);
  }

  const meanRecognize = average(recognizeValues);
  const meanProduce = average(produceValues);
  const meanListen = average(listenValues);
  const asymmetryGap = meanRecognize !== null && meanProduce !== null
    ? meanRecognize - meanProduce
    : null;
  const hasSkillAsymmetry = asymmetryGap !== null && asymmetryGap >= COACH_ASYMMETRY_MIN_DELTA;

  const skillMeans: { skill: Skill; mean: number }[] = [];
  if (meanRecognize !== null) skillMeans.push({ skill: 'recognize', mean: meanRecognize });
  if (meanProduce !== null) skillMeans.push({ skill: 'produce', mean: meanProduce });
  if (meanListen !== null) skillMeans.push({ skill: 'listen', mean: meanListen });
  skillMeans.sort((left, right) => left.mean - right.mean);

  const weakest = skillMeans[0] ?? null;

  return {
    total: words.length,
    gapCount,
    leechCount,
    matureCount,
    dueCount,
    meanRecognize,
    meanProduce,
    meanListen,
    asymmetryGap,
    hasSkillAsymmetry,
    weakestSkill: weakest ? weakest.skill : null,
    weakestSkillMean: weakest ? weakest.mean : null,
  };
}

export function filterWordsByMastery(
  words: readonly WordStrength[],
  filter: MasteryFilter,
  mnemonicConceptIds?: ReadonlySet<string>,
  now: number = Date.now(),
): WordStrength[] {
  if (filter === 'all') return [...words];
  return words.filter((word) => {
    if (filter === 'mnemonic') {
      return mnemonicConceptIds?.has(word.concept_id) ?? false;
    }
    const mastery = classifyWordMastery(word, now);
    if (filter === 'gap') return mastery.hasProductiveGap;
    if (filter === 'leech') return mastery.isLeech;
    return mastery.isMature;
  });
}

export function rankWordsForRecall(
  words: readonly WordStrength[],
  priority: RecallPriority = 'default',
  now: number = Date.now(),
): WordStrength[] {
  const scored = words.map((word) => {
    const mastery = classifyWordMastery(word, now);
    let weight = mastery.minRetrievability;
    if (priority === 'gap') {
      weight -= mastery.hasProductiveGap ? 1.5 : 0;
      weight -= mastery.productiveGap;
    } else if (priority === 'leech') {
      weight -= mastery.isLeech ? 1.5 : 0;
      weight -= Math.min(mastery.totalLapses, 5) * 0.15;
    } else {
      if (mastery.hasProductiveGap) weight -= 0.35;
      if (mastery.isLeech) weight -= 0.3;
      if (mastery.isDue) weight -= 0.2;
    }
    return { word, weight, minRetrievability: mastery.minRetrievability };
  });

  return scored
    .sort((left, right) => left.weight - right.weight || left.minRetrievability - right.minRetrievability)
    .map(({ word }) => word);
}

export function formatStabilityCompact(days: number): string {
  if (!Number.isFinite(days) || days <= 0) return '0d';
  if (days < 1) return '<1d';
  if (days < 60) return `${Math.round(days)}d`;
  const months = Math.round(days / 30);
  return `${months}mo`;
}
