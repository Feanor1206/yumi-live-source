// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isSoundEffectsEnabled,
  playChime,
  setSoundEffectsEnabled,
  SOUND_EFFECTS_STORAGE_KEY,
  subscribeSoundEffects,
  type ChimeKind,
} from './tactile-chimes';

type MockOscillator = {
  type: OscillatorType;
  frequency: {
    setValueAtTime: ReturnType<typeof vi.fn>;
    exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
  };
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  onended?: () => void;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
};

type MockGain = {
  gain: {
    setValueAtTime: ReturnType<typeof vi.fn>;
    exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
  };
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
};

function createAudioContextStub(initialState: AudioContextState = 'running') {
  const oscillators: MockOscillator[] = [];
  const gains: MockGain[] = [];
  const resume = vi.fn(async () => {});
  const suspend = vi.fn(async () => {});
  const destination = { maxChannelCount: 2 };
  let instances = 0;

  class MockAudioContext {
    state: AudioContextState = initialState;
    currentTime = 1;
    destination = destination;
    resume = () => resume().then(() => { this.state = 'running'; });
    suspend = () => suspend().then(() => { this.state = 'suspended'; });

    constructor() {
      instances += 1;
    }

    createOscillator() {
      const osc: MockOscillator = {
        type: 'sine',
        frequency: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      oscillators.push(osc);
      return osc;
    }

    createGain() {
      const gain: MockGain = {
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      gains.push(gain);
      return gain;
    }
  }

  return {
    MockAudioContext,
    oscillators,
    gains,
    resume,
    suspend,
    getInstances: () => instances,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('tactile-chimes preference & storage', () => {
  it('defaults to enabled and persists mute/unmute transitions with subscriber notifications', () => {
    expect(isSoundEffectsEnabled()).toBe(true);

    const listener = vi.fn();
    const unsubscribe = subscribeSoundEffects(listener);

    setSoundEffectsEnabled(false);
    expect(isSoundEffectsEnabled()).toBe(false);
    expect(window.localStorage.getItem(SOUND_EFFECTS_STORAGE_KEY)).toBe('false');
    expect(listener).toHaveBeenCalledTimes(1);

    setSoundEffectsEnabled(true);
    expect(isSoundEffectsEnabled()).toBe(true);
    expect(window.localStorage.getItem(SOUND_EFFECTS_STORAGE_KEY)).toBe('true');
    expect(listener).toHaveBeenCalledTimes(2);

    window.dispatchEvent(new StorageEvent('storage', { key: 'unrelated' }));
    expect(listener).toHaveBeenCalledTimes(2);

    window.dispatchEvent(new StorageEvent('storage', { key: SOUND_EFFECTS_STORAGE_KEY }));
    expect(listener).toHaveBeenCalledTimes(3);

    unsubscribe();
    setSoundEffectsEnabled(false);
    expect(listener).toHaveBeenCalledTimes(3);
  });
});

describe('playChime Web Audio synthesis', () => {
  const expectedNoteCounts: Record<ChimeKind, number> = {
    correct: 2,
    almost: 2,
    incorrect: 1,
    tileTap: 1,
    questComplete: 4,
  };

  it.each(Object.entries(expectedNoteCounts) as [ChimeKind, number][])(
    'synthesizes %s chime with %d oscillator note(s) and smooth gain envelopes',
    (kind, expectedNotes) => {
      const stub = createAudioContextStub('running');
      vi.stubGlobal('AudioContext', stub.MockAudioContext);

      playChime(kind);

      expect(stub.getInstances()).toBe(1);
      expect(stub.oscillators).toHaveLength(expectedNotes);
      expect(stub.gains).toHaveLength(expectedNotes);
      for (let i = 0; i < expectedNotes; i += 1) {
        expect(stub.oscillators[i].connect).toHaveBeenCalledWith(stub.gains[i]);
        expect(stub.gains[i].connect).toHaveBeenCalledTimes(1);
        expect(stub.gains[i].gain.setValueAtTime).toHaveBeenCalledWith(0.0001, expect.any(Number));
        expect(stub.gains[i].gain.exponentialRampToValueAtTime).toHaveBeenCalledTimes(2);
        expect(stub.oscillators[i].start).toHaveBeenCalledTimes(1);
        expect(stub.oscillators[i].stop).toHaveBeenCalledTimes(1);
      }
    },
  );

  it('resumes a suspended AudioContext and reuses the singleton across chimes', () => {
    const stub = createAudioContextStub('suspended');
    vi.stubGlobal('AudioContext', stub.MockAudioContext);

    playChime('tileTap');
    playChime('correct');

    expect(stub.getInstances()).toBe(1);
    expect(stub.resume).toHaveBeenCalledTimes(2);
    expect(stub.oscillators).toHaveLength(3);
  });

  it('suspends audio only after the last overlapping note ends', async () => {
    vi.useFakeTimers();
    const stub = createAudioContextStub();
    vi.stubGlobal('AudioContext', stub.MockAudioContext);
    playChime('correct');
    stub.oscillators[0].onended?.();
    await vi.advanceTimersByTimeAsync(1000);
    expect(stub.suspend).not.toHaveBeenCalled();
    stub.oscillators[1].onended?.();
    await vi.advanceTimersByTimeAsync(400);
    playChime('tileTap');
    await vi.advanceTimersByTimeAsync(1000);
    expect(stub.suspend).not.toHaveBeenCalled();
    stub.oscillators[2].onended?.();
    await vi.advanceTimersByTimeAsync(1000);
    expect(stub.suspend).toHaveBeenCalledOnce();
    for (const node of [...stub.oscillators, ...stub.gains]) expect(node.disconnect).toHaveBeenCalledOnce();
    playChime('tileTap');
    expect(stub.getInstances()).toBe(1);
    expect(stub.resume).toHaveBeenCalledOnce();
  });

  it('wakes a note started while the device was still suspending', async () => {
    vi.useFakeTimers();
    const stub = createAudioContextStub();
    let finish!: () => void;
    stub.suspend.mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve; }));
    vi.stubGlobal('AudioContext', stub.MockAudioContext);
    playChime('tileTap');
    stub.oscillators[0].onended?.();
    await vi.advanceTimersByTimeAsync(1000);
    playChime('tileTap');
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(stub.resume).toHaveBeenCalledOnce();
  });

  it('is a silent no-op when muted', () => {
    const stub = createAudioContextStub('running');
    vi.stubGlobal('AudioContext', stub.MockAudioContext);
    setSoundEffectsEnabled(false);

    playChime('questComplete');

    expect(stub.getInstances()).toBe(0);
    expect(stub.oscillators).toHaveLength(0);
  });

  it('skips audio when the browser cannot create a context', () => {
    vi.stubGlobal('AudioContext', undefined);
    expect(() => playChime('correct')).not.toThrow();

    vi.stubGlobal('AudioContext', function FailingAudioContext() {
      throw new Error('NotAllowedError');
    });
    expect(() => playChime('incorrect')).not.toThrow();
  });
});
