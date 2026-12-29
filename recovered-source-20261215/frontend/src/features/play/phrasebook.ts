import type { components as Content } from '@/api/generated/content';
import { getStarterConcepts } from '@/features/content/samples';
import { normalize } from '@/features/grading/grade';
import type { SavedWordInput } from '@/features/study/mnemonics';
import { primaryExpression } from './deck-utils';
import { callReplies, type CallStep } from './scripted-call';
import { hotelClips, peaceCorpsAudio, peaceCorpsScript } from './voice-clips';

type BundleConcept = Content['schemas']['BundleConcept'];

export type PhrasebookCategory = 'hotel' | 'greetings' | 'everyday';
export type PhrasebookTheme = 'all' | PhrasebookCategory;
export type PhrasebookSourceKind = 'peace_corps_clip' | 'peace_corps_reply' | 'starter';

export type PhrasebookAttribution = {
  label: string;
  license: string;
  sourceUrl?: string;
  audioSourceUrl?: string;
};

export type PhrasebookEntry = {
  id: string;
  theme: PhrasebookCategory;
  sourceKind: PhrasebookSourceKind;
  speaker?: 'reception' | 'caller';
  bi: string;
  vi: string;
  en?: string;
  audioUrl?: string;
  textOnly: boolean;
  attribution: PhrasebookAttribution;
};

const PEACE_CORPS_ATTRIBUTION: PhrasebookAttribution = {
  label: 'Peace Corps Vanuatu (2010), Lesson 9',
  license: 'Public Domain',
  sourceUrl: peaceCorpsScript,
  audioSourceUrl: peaceCorpsAudio,
};

const STARTER_ATTRIBUTION: PhrasebookAttribution = {
  label: 'Yumi Curriculum',
  license: 'Published curriculum',
};

const GREETING_STARTER_KEYS = new Set([
  'halo',
  'gud moning',
  'lukim yu',
  'tankyu tumas',
  'yu stap olsem wanem',
  'mi oraet',
  'nem blong mi hoang',
]);

// Keep the seven hotel recordings and six caller replies in conversation order.
const HOTEL_DIALOGUE_SEQUENCE: ReadonlyArray<{
  clipStep: CallStep;
  replyAfter?: { step: CallStep; index: number; id: string };
}> = [
  { clipStep: 'greeting', replyAfter: { step: 'greeting', index: 0, id: 'peace-corps:reply:rooms' } },
  { clipStep: 'rooms', replyAfter: { step: 'rooms', index: 0, id: 'peace-corps:reply:ask-price' } },
  { clipStep: 'price', replyAfter: { step: 'price', index: 0, id: 'peace-corps:reply:per-person' } },
  { clipStep: 'perPerson', replyAfter: { step: 'perPerson', index: 0, id: 'peace-corps:reply:confirm' } },
  { clipStep: 'stay', replyAfter: { step: 'stay', index: 0, id: 'peace-corps:reply:dates' } },
  { clipStep: 'confirmed', replyAfter: { step: 'confirmed', index: 0, id: 'peace-corps:reply:thanks' } },
  { clipStep: 'goodbye' },
];

export function buildPhrasebookEntries(concepts: readonly BundleConcept[] = []): PhrasebookEntry[] {
  const entries: PhrasebookEntry[] = [];

  for (const turn of HOTEL_DIALOGUE_SEQUENCE) {
    const clip = hotelClips[turn.clipStep];
    entries.push({
      id: `peace-corps:clip:${clip.id}`,
      theme: 'hotel',
      sourceKind: 'peace_corps_clip',
      speaker: 'reception',
      bi: clip.text,
      vi: clip.meaning.vi,
      en: clip.meaning.en,
      audioUrl: clip.url,
      textOnly: false,
      attribution: PEACE_CORPS_ATTRIBUTION,
    });

    if (turn.replyAfter) {
      const reply = callReplies[turn.replyAfter.step][turn.replyAfter.index];
      if (reply) {
        entries.push({
          id: turn.replyAfter.id,
          theme: 'hotel',
          sourceKind: 'peace_corps_reply',
          speaker: 'caller',
          bi: reply.text,
          vi: reply.meaning.vi,
          en: reply.meaning.en,
          textOnly: true,
          attribution: PEACE_CORPS_ATTRIBUTION,
        });
      }
    }
  }

  const liveAudioByBi = new Map<string, string>();
  for (const concept of concepts) {
    const biExpr = primaryExpression(concept, 'bi');
    const url = biExpr?.audio[0]?.url;
    if (biExpr?.text && url) {
      liveAudioByBi.set(normalize(biExpr.text, 'bi'), url);
    }
  }

  const greetings: PhrasebookEntry[] = [];
  const everydaySentences: PhrasebookEntry[] = [];
  const everydayWords: PhrasebookEntry[] = [];

  for (const concept of getStarterConcepts()) {
    const biExpr = primaryExpression(concept, 'bi');
    const viExpr = primaryExpression(concept, 'vi');
    if (!biExpr?.text || !viExpr?.text) continue;

    const normalizedBi = normalize(biExpr.text, 'bi');
    const audioUrl = biExpr.audio[0]?.url ?? liveAudioByBi.get(normalizedBi);
    const isGreeting = GREETING_STARTER_KEYS.has(normalizedBi);

    const entry: PhrasebookEntry = {
      id: concept.concept_id,
      theme: isGreeting ? 'greetings' : 'everyday',
      sourceKind: 'starter',
      bi: biExpr.text,
      vi: viExpr.text,
      ...(concept.gloss_en ? { en: concept.gloss_en } : {}),
      ...(audioUrl ? { audioUrl } : {}),
      textOnly: !audioUrl,
      attribution: STARTER_ATTRIBUTION,
    };

    if (isGreeting) greetings.push(entry);
    else if (concept.kind !== 'word') everydaySentences.push(entry);
    else everydayWords.push(entry);
  }

  entries.push(...greetings, ...everydaySentences, ...everydayWords);
  return entries;
}

export function filterPhrasebookEntries(
  entries: readonly PhrasebookEntry[],
  theme: PhrasebookTheme,
): PhrasebookEntry[] {
  if (theme === 'all') return [...entries];
  return entries.filter((entry) => entry.theme === theme);
}

export function getPlayablePhrasebookEntries(entries: readonly PhrasebookEntry[]): PhrasebookEntry[] {
  return entries.filter((entry) => Boolean(entry.audioUrl));
}

export function countPhrasebookByTheme(entries: readonly PhrasebookEntry[]): Record<PhrasebookTheme, number> {
  const counts: Record<PhrasebookTheme, number> = {
    all: entries.length,
    hotel: 0,
    greetings: 0,
    everyday: 0,
  };
  for (const entry of entries) {
    counts[entry.theme] += 1;
  }
  return counts;
}

export function toSavedWordInput(entry: PhrasebookEntry): SavedWordInput {
  return {
    conceptId: entry.id,
    bi: entry.bi,
    vi: entry.vi,
    ...(entry.en ? { glossEn: entry.en } : {}),
    ...(entry.audioUrl ? { audioUrl: entry.audioUrl } : {}),
  };
}
