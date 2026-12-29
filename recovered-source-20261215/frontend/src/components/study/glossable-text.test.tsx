// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClipAudioControls } from '@/components/ui/clip-audio-controls';
import { readDailyQuestsState } from '@/features/learn/daily-quests';
import type { Concept } from '@/features/study/hooks';
import messages from '@/i18n/messages/en.json';
import { GlossableText } from './glossable-text';

const saveMutate = vi.fn();

vi.mock('@/features/auth/hooks', () => ({
  useCurrentUser: () => ({ data: { id: 'user-42' } }),
}));

vi.mock('@/features/study/mnemonic-hooks', () => ({
  useSavedWords: () => ({ data: [] }),
  useSaveWord: () => ({
    mutate: (input: unknown, options?: { onSuccess?: () => void }) => {
      saveMutate(input);
      options?.onSuccess?.();
    },
    isPending: false,
  }),
}));

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, prefetch: _prefetch, ...props }: { href: string; children: ReactNode; prefetch?: boolean; [key: string]: unknown }) => {
    void _prefetch;
    return <a href={href} {...props}>{children}</a>;
  },
}));

const originalAudio = globalThis.Audio;

function createAudioMock() {
  const instances: Array<{
    src: string;
    playbackRate: number;
    defaultPlaybackRate: number;
    preservesPitch: boolean;
    loop: boolean;
    play: ReturnType<typeof vi.fn>;
    pause: ReturnType<typeof vi.fn>;
    onended: (() => void) | null;
    onerror: (() => void) | null;
  }> = [];

  class FakeAudio {
    src: string;
    playbackRate = 1;
    defaultPlaybackRate = 1;
    preservesPitch = false;
    loop = false;
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    play = vi.fn().mockResolvedValue(undefined);
    pause = vi.fn();
    constructor(src: string) {
      this.src = src;
      instances.push(this);
    }
  }

  Object.defineProperty(globalThis, 'Audio', { value: FakeAudio, writable: true, configurable: true });
  return instances;
}

function renderWithProviders(ui: ReactNode, withQuery = true) {
  const content = (
    <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
      {ui}
    </NextIntlClientProvider>
  );
  if (!withQuery) return render(content);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{content}</QueryClientProvider>);
}

beforeEach(() => {
  localStorage.clear();
  saveMutate.mockReset();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  Object.defineProperty(globalThis, 'Audio', { value: originalAudio, writable: true, configurable: true });
});

describe('GlossableText & ClipAudioControls', () => {
  it('opens a word definition and restores focus on Escape', async () => {
    const audioInstances = createAudioMock();
    const waterConcept: Concept = {
      concept_id: 'c-wota',
      kind: 'word',
      level: 1,
      pos: 'noun',
      gloss_en: 'water',
      expressions: [
        {
          expression_id: 'e-wota-bi',
          lang: 'bi',
          text: 'wota',
          is_primary: true,
          accepted_variants: [],
          tokens: null,
          audio: [{ audio_id: 'aud-wota', url: '/media/content-audio/wota.mp3', duration_ms: 600 }],
        },
        {
          expression_id: 'e-wota-vi',
          lang: 'vi',
          text: 'nước',
          is_primary: true,
          accepted_variants: [],
          tokens: null,
          audio: [],
        },
      ],
    };

    renderWithProviders(
      <div>
        <p>
          <GlossableText text="Halo Kokonat, mi dring wota." concepts={[waterConcept]} lang="bi" />
        </p>
        <button type="button">Outside target</button>
      </div>,
    );

    const haloBtn = screen.getByRole('button', { name: 'Halo' });
    const wotaBtn = screen.getByRole('button', { name: 'wota' });
    expect(screen.queryByRole('button', { name: 'Kokonat' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'dring' })).toBeNull();

    fireEvent.click(wotaBtn);
    const dialog = screen.getByRole('dialog', { name: `${messages.gloss.popupLabel}: wota` });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveTextContent('water');
    expect(dialog).toHaveTextContent('nước');

    const slowBtn = screen.getByRole('button', { name: `${messages.common.audioSlow} — wota` });
    fireEvent.click(slowBtn);
    expect(audioInstances).toHaveLength(1);
    expect(audioInstances[0]?.playbackRate).toBe(0.75);
    expect(audioInstances[0]?.preservesPitch).toBe(true);
    expect(readDailyQuestsState(null).audio).toBe(1);

    const saveBtn = screen.getByRole('button', { name: messages.gloss.saveWord });
    fireEvent.click(saveBtn);
    expect(saveMutate).toHaveBeenCalledWith(expect.objectContaining({
      conceptId: 'c-wota',
      bi: 'wota',
      vi: 'nước',
      glossEn: 'water',
      audioUrl: '/media/content-audio/wota.mp3',
    }));
    expect(screen.getByRole('button', { name: messages.gloss.savedWord })).toBeDisabled();

    expect(screen.getByRole('link', { name: messages.gloss.askYumi })).toHaveAttribute('href', '/assistant?q=wota');

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(wotaBtn).toHaveFocus();

    fireEvent.click(haloBtn);
    expect(screen.getByRole('dialog', { name: `${messages.gloss.popupLabel}: halo` })).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Outside target' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('supports 1x, 0.75x slow playback switching, and loop toggle in ClipAudioControls', () => {
    const audioInstances = createAudioMock();
    const onPlay = vi.fn();

    renderWithProviders(
      <ClipAudioControls
        url="/voice/peace-corps-vu/greeting.mp3"
        label="Greeting"
        allowLoop
        onPlay={onPlay}
      />,
      false,
    );

    const playBtn = screen.getByRole('button', { name: 'Greeting' });
    const slowBtn = screen.getByRole('button', { name: `${messages.common.audioSlow} — Greeting` });
    const loopBtn = screen.getByRole('button', { name: messages.common.audioLoop });

    fireEvent.click(loopBtn);
    expect(loopBtn).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(playBtn);
    expect(playBtn).toHaveAttribute('aria-pressed', 'true');
    expect(audioInstances[0]?.playbackRate).toBe(1);
    expect(audioInstances[0]?.loop).toBe(true);
    expect(onPlay).toHaveBeenLastCalledWith(1);

    // Changing speed should replay the clip. Pressing the same speed again stops it.
    fireEvent.click(slowBtn);
    expect(slowBtn).toHaveAttribute('aria-pressed', 'true');
    expect(playBtn).toHaveAttribute('aria-pressed', 'false');
    expect(audioInstances[1]?.playbackRate).toBe(0.75);
    expect(audioInstances[1]?.preservesPitch).toBe(true);
    expect(onPlay).toHaveBeenLastCalledWith(0.75);

    fireEvent.click(slowBtn);
    expect(slowBtn).toHaveAttribute('aria-pressed', 'false');
    expect(audioInstances[1]?.pause).toHaveBeenCalled();
  });

  it('never claims a word is saved when browser storage fails; the learner can retry', async () => {
    renderWithProviders(
      <p>
        <GlossableText text="Mifala jajem namba blo hed." lang="bi" />
      </p>,
      false,
    );

    const bloBtn = screen.getByRole('button', { name: 'blo' });
    fireEvent.click(bloBtn);
    const dialog = screen.getByRole('dialog', { name: `${messages.gloss.popupLabel}: blong` });
    expect(dialog).toHaveTextContent('of');

    fireEvent.click(screen.getByRole('button', { name: messages.gloss.saveWord }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(messages.mnemonics.saveError));
    expect(screen.getByRole('button', { name: messages.gloss.saveWord })).toBeEnabled();
    expect(screen.queryByRole('button', { name: messages.gloss.savedWord })).toBeNull();
  });
});
