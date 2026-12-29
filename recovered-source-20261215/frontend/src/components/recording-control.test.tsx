// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, expect, it, vi } from 'vitest';
import messages from '@/i18n/messages/en.json';
import { RecordingControl } from './recording-control';

const recording = vi.hoisted(() => ({
  stream: {} as MediaStream,
  stop: vi.fn(),
}));

vi.mock('@/features/speech/use-recording', () => ({
  useRecording: () => ({ status: 'recording', stream: recording.stream, start: vi.fn(), stop: recording.stop }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('shows microphone levels only during recording and closes the audio context on unmount', () => {
  vi.useFakeTimers();
  const close = vi.fn(async () => undefined);
  const disconnect = vi.fn();
  const createMediaStreamSource = vi.fn(() => ({ connect: vi.fn(), disconnect }));
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('AudioContext', class {
    close = close;
    resume = vi.fn(async () => undefined);
    createMediaStreamSource = createMediaStreamSource;
    createAnalyser = () => ({
      fftSize: 256,
      getByteTimeDomainData: (samples: Uint8Array) => samples.fill(192),
    });
  });

  const { container, unmount } = render(
    <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
      <RecordingControl disabled={false} onRecorded={vi.fn()} />
    </NextIntlClientProvider>,
  );
  expect(screen.getByRole('button', { name: 'Stop recording' })).toBeVisible();
  expect(createMediaStreamSource).toHaveBeenCalledWith(recording.stream);
  const bar = container.querySelector<HTMLSpanElement>('.recording-waveform span');
  expect(bar).not.toBeNull();
  act(() => vi.advanceTimersByTime(120));
  expect(bar?.style.transform).toBe('scaleY(1)');
  unmount();
  expect(disconnect).toHaveBeenCalledOnce();
  expect(close).toHaveBeenCalledOnce();
});

it('guards against missing window.matchMedia when rendering the recording waveform', () => {
  const close = vi.fn(async () => undefined);
  const disconnect = vi.fn();
  const createMediaStreamSource = vi.fn(() => ({ connect: vi.fn(), disconnect }));
  vi.stubGlobal('matchMedia', undefined);
  vi.stubGlobal('AudioContext', class {
    close = close;
    resume = vi.fn(async () => undefined);
    createMediaStreamSource = createMediaStreamSource;
    createAnalyser = () => ({ fftSize: 256, getByteTimeDomainData: vi.fn() });
  });

  const { unmount } = render(
    <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
      <RecordingControl disabled={false} onRecorded={vi.fn()} />
    </NextIntlClientProvider>,
  );
  expect(screen.getByRole('button', { name: 'Stop recording' })).toBeVisible();
  expect(createMediaStreamSource).toHaveBeenCalledWith(recording.stream);
  unmount();
  expect(disconnect).toHaveBeenCalledOnce();
  expect(close).toHaveBeenCalledOnce();
});

it('skips waveform AudioContext setup when prefers-reduced-motion matches', () => {
  const createMediaStreamSource = vi.fn();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubGlobal('AudioContext', class {
    createMediaStreamSource = createMediaStreamSource;
  });

  render(
    <NextIntlClientProvider messages={messages} locale="en" timeZone="UTC">
      <RecordingControl disabled={false} onRecorded={vi.fn()} />
    </NextIntlClientProvider>,
  );
  expect(createMediaStreamSource).not.toHaveBeenCalled();
});
