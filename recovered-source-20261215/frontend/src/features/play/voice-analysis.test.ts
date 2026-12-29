import { afterEach, expect, it, vi } from 'vitest';
import { analyzeVoice, compareVoiceSample } from './voice-analysis';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const sampleRate = 8_000;

it('aligns the start of speech and keeps the gap between words', () => {
  const samples = Float32Array.from({ length: sampleRate * 2 }, (_, index) => {
    const time = index / sampleRate;
    return (time >= .2 && time < .6 || time >= 1 && time < 1.6)
      ? .3 * Math.sin(2 * Math.PI * 180 * time) : 0;
  });
  const shape = analyzeVoice(samples, sampleRate, true);
  expect(shape?.duration).toBeCloseTo(1.4, 1);
  expect(shape?.peaks[Math.floor(shape.peaks.length * .43)]).toBe(0);
  const pitches = shape?.pitch.filter(({ hz }) => hz !== null).map(({ hz }) => hz as number) ?? [];
  expect(pitches.length).toBeGreaterThan(10);
  expect(pitches.every((hz) => Math.abs(hz - 180) < 7)).toBe(true);
});

it('does not invent a waveform or pitch for a silent mic', () => {
  expect(analyzeVoice(new Float32Array(sampleRate), sampleRate, true)).toBeNull();
});

it('returns error when the sample fetch fails or rejects in compareVoiceSample', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
  await expect(compareVoiceSample(new Blob(['a']), 'https://example.test/sample.mp3', false)).resolves.toBe('error');

  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network'); }));
  await expect(compareVoiceSample(new Blob(['a']), 'https://example.test/sample.mp3', false)).resolves.toBe('error');
});

function fakeVoiceDecoder() {
  const pcm = Float32Array.from({ length: sampleRate / 4 }, (_, i) => .2 * Math.sin(2 * Math.PI * 180 * i / sampleRate));
  const channel = vi.fn(() => pcm);
  const audio = { sampleRate, getChannelData: channel };
  const decode = vi.fn<(file: ArrayBuffer) => Promise<typeof audio>>().mockResolvedValue(audio);
  const fetchSample = vi.fn<(url: string) => Promise<Response>>().mockImplementation(async () => new Response(Uint8Array.of(1)));
  vi.stubGlobal('OfflineAudioContext', class { decodeAudioData = decode; });
  vi.stubGlobal('fetch', fetchSample);
  return { decode, channel, fetchSample };
}

it('decodes a static reference once per mode, but always decodes each private take', async () => {
  const { fetchSample, decode } = fakeVoiceDecoder();
  const url = '/voice/retry-test.mp3';
  const take = (id: number) => new Blob([Uint8Array.of(id)]);
  for (const id of [2, 3, 4]) {
    expect(await compareVoiceSample(take(id), url, true)).toMatchObject({
      reference: { duration: .25 }, learner: { duration: .25 },
    });
  }
  expect(fetchSample).toHaveBeenCalledTimes(1);
  expect(decode.mock.calls.map(([file]) => new Uint8Array(file)[0]).sort()).toEqual([1, 2, 3, 4]);
  expect(await compareVoiceSample(take(5), url, false)).toMatchObject({ reference: { pitch: [] } });
  expect(fetchSample).toHaveBeenCalledTimes(2);
});

it('evicts the least recently used reference and does not cache a failed load', async () => {
  const { fetchSample } = fakeVoiceDecoder();
  const take = (url: string) => compareVoiceSample(new Blob(['mic']), '/voice/lru/' + url, false);
  fetchSample.mockRejectedValueOnce(new Error('offline'));
  expect(await take('a')).toBe('error');
  for (const url of ['a', 'b', 'c', 'd', 'a', 'e', 'a', 'b']) await take(url);
  expect(fetchSample.mock.calls.map(([url]) => url.split('/').pop())).toEqual(['a', 'a', 'b', 'c', 'd', 'e', 'b']);
});

it('refreshes a static URL in a long-lived tab, even if it is used regularly', async () => {
  const { fetchSample } = fakeVoiceDecoder();
  const now = vi.spyOn(Date, 'now').mockReturnValue(0);
  const take = () => compareVoiceSample(new Blob(['mic']), '/voice/updated-reference.mp3', false);
  await take();
  now.mockReturnValue(9 * 60_000);
  await take();
  now.mockReturnValue(10 * 60_000);
  await take();
  expect(fetchSample).toHaveBeenCalledTimes(2);
});

it('skips waveform and pitch analysis if the learner leaves during native decoding', async () => {
  const { fetchSample, decode, channel } = fakeVoiceDecoder();
  const ac = new AbortController();
  const url = '/voice/aborted-retry.mp3';
  decode.mockImplementationOnce(async () => {
    ac.abort();
    return { sampleRate, getChannelData: channel };
  });
  expect(await compareVoiceSample(new Blob(['mic']), url, true, ac.signal)).toBe('error');
  expect(channel).not.toHaveBeenCalled();
  await compareVoiceSample(new Blob(['mic']), url, true);
  expect(fetchSample).toHaveBeenCalledTimes(2);
  expect(channel).toHaveBeenCalledTimes(2);
});
