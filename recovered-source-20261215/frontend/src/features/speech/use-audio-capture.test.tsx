// @vitest-environment jsdom

import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useAudioCapture } from './use-audio-capture';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules(); });

it('closes a microphone granted after the learner leaves without starting a recording', async () => {
  let grant!: (stream: MediaStream) => void;
  const stop = vi.fn();
  const getUserMedia = vi.fn(() => new Promise<MediaStream>((resolve) => { grant = resolve; }));
  const recorder = vi.fn();
  Object.assign(recorder, { isTypeSupported: () => true });
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  vi.stubGlobal('MediaRecorder', recorder);
  const receive = vi.fn();
  const hook = renderHook(() => useAudioCapture((clip) => clip, receive));
  let pending: Promise<boolean> | undefined;
  act(() => { pending = hook.result.current.start(); });
  hook.unmount();
  grant({ getTracks: () => [{ stop }] } as unknown as MediaStream);

  expect(await pending).toBe(false);
  expect(stop).toHaveBeenCalledOnce();
  expect(recorder).not.toHaveBeenCalled();
  expect(receive.mock.calls).toEqual([[null]]);
});

it('falls back to the negotiated mimeType when MediaRecorder leaves mimeType empty', async () => {
  let stopRecording!: () => void;
  const stop = vi.fn();
  const getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop }] }) as unknown as MediaStream);
  class FakeRecorder {
    mimeType = '';
    state = 'inactive';
    stream: MediaStream;
    ondataavailable?: (event: { data: Blob }) => void;
    onstop?: () => Promise<void>;
    constructor(stream: MediaStream) {
      this.stream = stream;
      stopRecording = () => this.stop();
    }
    start() { this.state = 'recording'; }
    stop() {
      this.state = 'inactive';
      this.ondataavailable?.({ data: new Blob(['audio']) });
      void this.onstop?.();
    }
    static isTypeSupported = (type: string) => type === 'audio/mp4';
  }
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  const receive = vi.fn();
  const hook = renderHook(() => useAudioCapture((clip) => clip, receive));

  await act(async () => { await hook.result.current.start(); });
  await act(async () => { stopRecording(); });

  const clip = receive.mock.calls.find(([value]) => value !== null)?.[0] as Blob | undefined;
  expect(clip?.type).toBe('audio/mp4');
  expect(stop).toHaveBeenCalledOnce();
});

it('normalizes browser MIME aliases before requesting a speech upload slot', async () => {
  vi.stubEnv('NEXT_PUBLIC_API_BASE', 'https://app.example.test');
  vi.resetModules();
  const fetch = vi.fn(async (input: Request | string) => {
    const url = typeof input === 'string' ? input : input.url;
    if (url.includes('/v1/uploads')) {
      return Response.json({
        audio_key: 'recordings/clip.mp3',
        upload_url: 'https://upload.example.test/clip',
        method: 'PUT',
        headers: { 'Content-Type': 'audio/mpeg' },
        expires_at: '2026-12-05T00:00:00Z',
      }, { status: 201 });
    }
    return new Response(null, { status: 204 });
  });
  vi.stubGlobal('fetch', fetch);

  const { uploadAudio } = await import('./use-recording');
  const key = await uploadAudio(new Blob(['abc'], { type: 'audio/mp3' }), 'recording');
  expect(key).toBe('recordings/clip.mp3');
  const firstReq = fetch.mock.calls[0][0] as Request;
  expect(await firstReq.json()).toMatchObject({ content_type: 'audio/mpeg', purpose: 'recording' });
});
