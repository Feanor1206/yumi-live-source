// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, expect, it, vi } from 'vitest';
import messages from '@/i18n/messages/en.json';
import { WordOfDayView } from './word-of-day';

type FakeAudioInstance = {
  src: string;
  onended: (() => void) | null;
  onerror: (() => void) | null;
  pause: ReturnType<typeof vi.fn>;
  play: ReturnType<typeof vi.fn>;
  rejectPlay: (reason?: unknown) => void;
};

const originalAudio = globalThis.Audio;

function installFakeAudio() {
  const instances: FakeAudioInstance[] = [];
  class FakeAudio {
    src: string;
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    pause = vi.fn();
    play: ReturnType<typeof vi.fn>;
    rejectPlay!: (reason?: unknown) => void;

    constructor(src: string) {
      this.src = src;
      const pending = new Promise<void>((_, reject) => {
        this.rejectPlay = reject;
      });
      this.play = vi.fn(() => pending);
      instances.push(this);
    }
  }
  Object.defineProperty(globalThis, 'Audio', { value: FakeAudio, writable: true, configurable: true });
  return instances;
}

afterEach(() => {
  cleanup();
  Object.defineProperty(globalThis, 'Audio', { value: originalAudio, writable: true, configurable: true });
});

it('detaches old handlers and ignores stale play() rejections during rapid stop/play', async () => {
  const instances = installFakeAudio();
  render(
    <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
      <WordOfDayView entry={{
        word: 'Tankyu tumas',
        meaning: 'Thank you very much',
        lang: 'bi',
        meaningLang: 'en',
        audioUrl: '/media/content-audio/tankyu.mp4',
      }} />
    </NextIntlClientProvider>,
  );

  const button = screen.getByRole('button', { name: 'Play pronunciation' });
  fireEvent.click(button);
  expect(instances).toHaveLength(1);
  expect(button).toHaveAttribute('aria-pressed', 'true');

  // Stop while first play() promise is still pending, then start a fresh clip immediately.
  fireEvent.click(button);
  expect(instances[0].pause).toHaveBeenCalledTimes(1);
  expect(instances[0].onended).toBeNull();
  expect(instances[0].onerror).toBeNull();
  expect(button).toHaveAttribute('aria-pressed', 'false');

  fireEvent.click(button);
  expect(instances).toHaveLength(2);
  expect(button).toHaveAttribute('aria-pressed', 'true');

  // The first clip can fail after the second one starts playing.
  await act(async () => {
    instances[0].rejectPlay(new Error('Aborted'));
    await Promise.resolve();
  });
  expect(button).toHaveAttribute('aria-pressed', 'true');

  act(() => {
    instances[1].onended?.();
  });
  expect(button).toHaveAttribute('aria-pressed', 'false');
});

it('pauses and detaches audio on unmount while play() is pending', async () => {
  const instances = installFakeAudio();
  const { unmount } = render(
    <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
      <WordOfDayView entry={{
        word: 'Halo',
        meaning: 'Hello',
        lang: 'bi',
        meaningLang: 'en',
        audioUrl: '/media/content-audio/halo.mp4',
      }} />
    </NextIntlClientProvider>,
  );

  fireEvent.click(screen.getByRole('button', { name: 'Play pronunciation' }));
  expect(instances).toHaveLength(1);

  unmount();
  expect(instances[0].pause).toHaveBeenCalledTimes(1);
  expect(instances[0].onended).toBeNull();
  expect(instances[0].onerror).toBeNull();

  await act(async () => {
    instances[0].rejectPlay(new Error('Unmounted'));
    await Promise.resolve();
  });
});

it('reveals and hides the meaning on successive taps', () => {
  render(
    <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
      <WordOfDayView entry={{
        word: 'Tankyu tumas',
        meaning: 'Thank you very much',
        lang: 'bi',
        meaningLang: 'en',
        audioUrl: '/media/content-audio/tankyu.mp4',
      }} />
    </NextIntlClientProvider>,
  );

  expect(screen.getByText('Tankyu tumas')).toBeVisible();
  expect(screen.queryByText('Thank you very much')).toBeNull();

  const toggleButton = screen.getByRole('button', { name: 'Show meaning' });
  expect(toggleButton).toHaveAttribute('aria-expanded', 'false');

  fireEvent.click(toggleButton);
  const meaning = screen.getByText('Thank you very much');
  expect(meaning).toBeVisible();
  expect(meaning).toHaveAttribute('lang', 'en');
  expect(screen.getByText('Meaning shown: Thank you very much')).toBeInTheDocument();

  const hideButton = screen.getByRole('button', { name: 'Hide meaning' });
  expect(hideButton).toHaveAttribute('aria-expanded', 'true');

  fireEvent.click(hideButton);
  expect(screen.queryByText('Thank you very much')).toBeNull();
  expect(screen.getByRole('button', { name: 'Show meaning' })).toHaveAttribute('aria-expanded', 'false');
});

it('keeps the answer out of both layers on hover and focus until explicitly opened by keyboard', async () => {
  const user = userEvent.setup();
  render(
    <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
      <WordOfDayView entry={{ word: 'Halo', meaning: 'Hello', lang: 'bi', meaningLang: 'en' }} />
    </NextIntlClientProvider>,
  );
  const reveal = screen.getByRole('button', { name: 'Show meaning' });
  await user.hover(screen.getByText('Halo'));
  await user.hover(reveal);
  await user.tab();
  expect(reveal).toHaveFocus();
  expect(screen.queryByText('Hello')).toBeNull();
  await user.keyboard('{Enter}');
  expect(screen.getByText('Hello')).toBeVisible();
  expect(screen.getByText('English')).toBeVisible();
  await user.keyboard(' ');
  expect(screen.queryByText('Hello')).toBeNull();
  expect(screen.queryByText('English')).toBeNull();
  expect(reveal).toHaveFocus();
});
