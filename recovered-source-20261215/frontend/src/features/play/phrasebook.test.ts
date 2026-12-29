import { describe, expect, it } from 'vitest';
import { getStarterConcepts } from '@/features/content/samples';
import {
  buildPhrasebookEntries,
  countPhrasebookByTheme,
  filterPhrasebookEntries,
  getPlayablePhrasebookEntries,
  toSavedWordInput,
} from './phrasebook';
import { callReplies } from './scripted-call';
import { hotelClips } from './voice-clips';

describe('Peace Corps Interactive Phrasebook data engine', () => {
  it('combines the hotel dialogue with starter phrases', () => {
    const entries = buildPhrasebookEntries();

    const verifiedBislama = new Set<string>([
      ...Object.values(hotelClips).map((clip) => clip.text),
      ...Object.values(callReplies).flatMap((replies) => replies.map((reply) => reply.text)),
      ...getStarterConcepts().flatMap((c) => c.expressions.filter((e) => e.lang === 'bi').map((e) => e.text)),
    ]);

    for (const entry of entries) {
      expect(verifiedBislama.has(entry.bi)).toBe(true);
      expect(entry.vi.trim().length).toBeGreaterThan(0);
    }

    const clips = entries.filter((e) => e.sourceKind === 'peace_corps_clip');
    const replies = entries.filter((e) => e.sourceKind === 'peace_corps_reply');
    const starters = entries.filter((e) => e.sourceKind === 'starter');

    expect(clips).toHaveLength(7);
    expect(clips.every((clip) => Boolean(clip.audioUrl) && !clip.textOnly)).toBe(true);

    expect(replies).toHaveLength(6);
    expect(new Set(replies.map((r) => r.bi)).size).toBe(6);
    expect(replies.every((reply) => !reply.audioUrl && reply.textOnly)).toBe(true);

    expect(starters).toHaveLength(13);

    const entryTexts = new Set(entries.map((e) => e.bi));
    for (const clip of Object.values(hotelClips)) {
      expect(entryTexts.has(clip.text)).toBe(true);
    }
    for (const replyList of Object.values(callReplies)) {
      for (const reply of replyList) {
        expect(entryTexts.has(reply.text)).toBe(true);
      }
    }
  });

  it('filters by theme, counts accurately, identifies playable audio clips, and converts to SavedWordInput', () => {
    const entries = buildPhrasebookEntries();
    const counts = countPhrasebookByTheme(entries);

    expect(counts.hotel).toBe(13);
    expect(counts.greetings).toBe(7);
    expect(counts.everyday).toBe(6);
    expect(counts.all).toBe(26);

    const hotelOnly = filterPhrasebookEntries(entries, 'hotel');
    expect(hotelOnly).toHaveLength(13);
    expect(getPlayablePhrasebookEntries(hotelOnly)).toHaveLength(7);

    const greetingsOnly = filterPhrasebookEntries(entries, 'greetings');
    expect(greetingsOnly.map((e) => e.bi)).toContain('tankyu tumas');

    const everydayOnly = filterPhrasebookEntries(entries, 'everyday');
    expect(everydayOnly[0].bi).toBe('mi wantem dring wota');
    expect(everydayOnly[1].bi).toBe('mi wantem kakae');

    const savedInput = toSavedWordInput(hotelOnly[0]);
    expect(savedInput).toEqual({
      conceptId: 'peace-corps:clip:greeting',
      bi: hotelClips.greeting.text,
      vi: hotelClips.greeting.meaning.vi,
      glossEn: hotelClips.greeting.meaning.en,
      audioUrl: hotelClips.greeting.url,
    });
  });

  it('enriches starter phrases with live approved audio from Content API concepts when available', () => {
    const starterConcepts = getStarterConcepts();
    const halo = starterConcepts.find((c) => c.expressions.some((e) => e.lang === 'bi' && e.text === 'halo'));
    expect(halo).toBeDefined();

    const withLiveAudio = {
      ...halo!,
      expressions: halo!.expressions.map((expr) =>
        expr.lang === 'bi'
          ? { ...expr, audio: [{ audio_id: 'a1', url: '/media/content-audio/halo.mp3', duration_ms: 800 }] }
          : expr,
      ),
    };

    const entries = buildPhrasebookEntries([withLiveAudio]);
    const haloEntry = entries.find((e) => e.bi === 'halo');
    expect(haloEntry?.audioUrl).toBe('/media/content-audio/halo.mp3');
    expect(haloEntry?.textOnly).toBe(false);
    expect(getPlayablePhrasebookEntries(entries)).toHaveLength(8);
  });
});
