import fixture from '@/mocks/sample-import.json';
import type { YumiReaction } from './pet-events';

export type YumiWhisperTrigger = 'route' | 'roam' | 'combo' | 'shy' | 'flying' | YumiReaction;

export type YumiPetMessageKey =
  | 'greetLanding'
  | 'greetLearn'
  | 'greetPlay'
  | 'greetAssistant'
  | 'greetWords'
  | 'greetDefault'
  | 'reactCelebrate'
  | 'reactEncourage'
  | 'reactListen'
  | 'reactCurious'
  | 'reactPet'
  | 'reactRoam'
  | 'comboCheer'
  | 'shyWhisper'
  | 'flyingWhisper';

export type VerifiedPetPhrase = {
  conceptId: string;
  bislama: string;
  glossVi: string;
  glossEn: string;
};

export type YumiWhisper = {
  bislama: string;
  gloss: string;
  messageKey: YumiPetMessageKey;
  conceptId: string;
};

function stripLocalePrefix(pathname: string): string {
  const clean = pathname.split(/[?#]/, 1)[0] ?? '/';
  const stripped = clean.replace(/^\/(vi|en)(?=\/|$)/i, '');
  return stripped.length === 0 ? '/' : stripped;
}

export function shouldAutoRestPath(pathname: string): boolean {
  const normalized = stripLocalePrefix(pathname);
  if (!/^\/session(\/|$)/.test(normalized)) return false;
  return !/^\/session\/[^/]+\/done(\/|$)/.test(normalized);
}

function capitalize(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatBislamaPhrase(text: string): string {
  const capitalized = capitalize(text.trim());
  if (!capitalized) return capitalized;
  const end = capitalized.charAt(capitalized.length - 1);
  if (end === '!' || end === '?' || end === '.') return capitalized;
  return `${capitalized}!`;
}

const PET_CONCEPT_IDS: readonly string[] = [
  'greet.halo',
  'greet.gud_moning',
  'greet.tankyu_tumas',
  'greet.lukim_yu',
  'greet.how_are_you',
  'greet.im_fine',
];

const verifiedPhraseMap = new Map<string, VerifiedPetPhrase>();

for (const concept of fixture.concepts) {
  if (concept.status !== 'published') continue;
  if (!PET_CONCEPT_IDS.includes(concept.external_id)) continue;
  const biPrimary = concept.expressions.find((expr) => expr.lang === 'bi' && expr.is_primary)?.text;
  const viPrimary = concept.expressions.find((expr) => expr.lang === 'vi' && expr.is_primary)?.text;
  if (!biPrimary || !viPrimary) continue;
  verifiedPhraseMap.set(concept.external_id, {
    conceptId: concept.external_id,
    bislama: formatBislamaPhrase(biPrimary),
    glossVi: capitalize(viPrimary),
    glossEn: capitalize(concept.gloss_en || viPrimary),
  });
}

export const VERIFIED_PET_PHRASES: readonly VerifiedPetPhrase[] = [...verifiedPhraseMap.values()];

function resolveVerifiedPhrase(conceptId: string): VerifiedPetPhrase {
  const exact = verifiedPhraseMap.get(conceptId);
  if (exact) return exact;
  const fallback = VERIFIED_PET_PHRASES[0];
  if (fallback) return fallback;
  return {
    conceptId: 'greet.halo',
    bislama: 'Halo!',
    glossVi: 'Xin chào',
    glossEn: 'Hello',
  };
}

type WhisperPool = {
  messageKey: YumiPetMessageKey;
  conceptIds: readonly string[];
};

function routeWhisperPool(pathname: string): WhisperPool {
  const path = stripLocalePrefix(pathname);
  if (path === '/') {
    return { messageKey: 'greetLanding', conceptIds: ['greet.halo', 'greet.gud_moning', 'greet.how_are_you'] };
  }
  if (/^\/(learn|lesson|onboarding)(\/|$)/.test(path)) {
    return { messageKey: 'greetLearn', conceptIds: ['greet.halo', 'greet.gud_moning', 'greet.im_fine'] };
  }
  if (/^\/play(\/|$)/.test(path)) {
    return { messageKey: 'greetPlay', conceptIds: ['greet.halo', 'greet.tankyu_tumas', 'greet.lukim_yu'] };
  }
  if (/^\/assistant(\/|$)/.test(path)) {
    return { messageKey: 'greetAssistant', conceptIds: ['greet.how_are_you', 'greet.halo', 'greet.gud_moning'] };
  }
  if (/^\/(words|dictionary|review)(\/|$)/.test(path)) {
    return { messageKey: 'greetWords', conceptIds: ['greet.gud_moning', 'greet.how_are_you', 'greet.im_fine'] };
  }
  return { messageKey: 'greetDefault', conceptIds: ['greet.halo', 'greet.lukim_yu', 'greet.gud_moning'] };
}

function triggerWhisperPool(pathname: string, trigger: YumiWhisperTrigger): WhisperPool {
  switch (trigger) {
    case 'route':
      return routeWhisperPool(pathname);
    case 'celebrate':
      return { messageKey: 'reactCelebrate', conceptIds: ['greet.tankyu_tumas', 'greet.halo', 'greet.im_fine'] };
    case 'encourage':
      return { messageKey: 'reactEncourage', conceptIds: ['greet.im_fine', 'greet.halo', 'greet.lukim_yu'] };
    case 'listen':
      return { messageKey: 'reactListen', conceptIds: ['greet.halo', 'greet.gud_moning', 'greet.how_are_you'] };
    case 'curious':
      return { messageKey: 'reactCurious', conceptIds: ['greet.how_are_you', 'greet.halo', 'greet.gud_moning'] };
    case 'pet':
      return { messageKey: 'reactPet', conceptIds: ['greet.tankyu_tumas', 'greet.im_fine', 'greet.halo'] };
    case 'combo':
      return { messageKey: 'comboCheer', conceptIds: ['greet.tankyu_tumas', 'greet.halo'] };
    case 'roam':
      return { messageKey: 'reactRoam', conceptIds: ['greet.lukim_yu', 'greet.halo', 'greet.gud_moning'] };
    case 'shy':
      return { messageKey: 'shyWhisper', conceptIds: ['greet.im_fine', 'greet.halo'] };
    case 'flying':
      return { messageKey: 'flyingWhisper', conceptIds: ['greet.halo', 'greet.lukim_yu'] };
  }
}

export function pickYumiWhisper(
  pathname: string,
  locale: string,
  trigger: YumiWhisperTrigger = 'route',
  index = 0,
): YumiWhisper {
  const pool = triggerWhisperPool(pathname, trigger);
  const safeIndex = Math.abs(Math.trunc(Number.isFinite(index) ? index : 0)) % pool.conceptIds.length;
  const conceptId = pool.conceptIds[safeIndex] ?? 'greet.halo';
  const phrase = resolveVerifiedPhrase(conceptId);
  return {
    bislama: phrase.bislama,
    gloss: locale === 'en' ? phrase.glossEn : phrase.glossVi,
    messageKey: pool.messageKey,
    conceptId: phrase.conceptId,
  };
}
