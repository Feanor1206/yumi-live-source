export type ChimeKind = 'correct' | 'almost' | 'incorrect' | 'tileTap' | 'questComplete';

export const SOUND_EFFECTS_STORAGE_KEY = 'yumi:sound-effects:v1';
export const SOUND_EFFECTS_CHANGE_EVENT = 'yumi:sound-effects-change';

type ToneSpec = {
  freq: number;
  delay: number;
  duration: number;
  gain: number;
  type: OscillatorType;
  endFreq?: number;
};

type AudioContextCtor = new () => AudioContext;

const CHIME_RECIPES: Record<ChimeKind, readonly ToneSpec[]> = {
  correct: [
    { freq: 523.25, delay: 0, duration: 0.16, gain: 0.12, type: 'sine' },
    { freq: 783.99, delay: 0.075, duration: 0.24, gain: 0.13, type: 'sine' },
  ],
  almost: [
    { freq: 587.33, delay: 0, duration: 0.14, gain: 0.1, type: 'sine' },
    { freq: 659.25, delay: 0.07, duration: 0.18, gain: 0.1, type: 'sine' },
  ],
  incorrect: [
    { freq: 230, delay: 0, duration: 0.17, gain: 0.09, type: 'triangle', endFreq: 172 },
  ],
  tileTap: [
    { freq: 640, delay: 0, duration: 0.055, gain: 0.055, type: 'triangle', endFreq: 520 },
  ],
  questComplete: [
    { freq: 523.25, delay: 0, duration: 0.16, gain: 0.11, type: 'sine' },
    { freq: 659.25, delay: 0.065, duration: 0.18, gain: 0.11, type: 'sine' },
    { freq: 783.99, delay: 0.13, duration: 0.2, gain: 0.12, type: 'sine' },
    { freq: 1046.5, delay: 0.195, duration: 0.3, gain: 0.13, type: 'sine' },
  ],
};

type ChimeEngine = {
  context: AudioContext;
  ctor: AudioContextCtor;
  sounding: number;
  idleTimer?: ReturnType<typeof setTimeout>;
};
let cachedEngine: ChimeEngine | null = null;
const idleGraceMs = 600;

function resolveAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & typeof globalThis & { webkitAudioContext?: AudioContextCtor };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function getChimeEngine(): ChimeEngine | null {
  const Ctor = resolveAudioContextCtor();
  if (!Ctor) return null;
  if (cachedEngine && cachedEngine.ctor === Ctor && cachedEngine.context.state !== 'closed') {
    return cachedEngine;
  }
  try {
    cachedEngine = { context: new Ctor(), ctor: Ctor, sounding: 0 };
    return cachedEngine;
  } catch {
    return null;
  }
}

function restWhenSilent(engine: ChimeEngine) {
  if (engine.sounding) return;
  const ctx = engine.context;
  if (typeof ctx.suspend !== 'function') return;
  clearTimeout(engine.idleTimer);
  engine.idleTimer = setTimeout(() => {
    engine.idleTimer = undefined;
    if (engine.sounding || ctx.state !== 'running') return;
    // Unlike close(), suspend() releases the audio device without making the
    // next tile tap construct a new context. Check for taps racing suspension.
    void ctx.suspend().then(() => {
      if (engine.sounding && ctx.state === 'suspended') return ctx.resume();
    }).catch(() => {});
  }, idleGraceMs);
}

export function isSoundEffectsEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(SOUND_EFFECTS_STORAGE_KEY);
    return raw !== 'false' && raw !== '0';
  } catch {
    return true;
  }
}

export function setSoundEffectsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOUND_EFFECTS_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    /* localStorage may be unavailable in private browsing */
  }
  window.dispatchEvent(new Event(SOUND_EFFECTS_CHANGE_EVENT));
}

export function subscribeSoundEffects(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === SOUND_EFFECTS_STORAGE_KEY) listener();
  };
  window.addEventListener(SOUND_EFFECTS_CHANGE_EVENT, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(SOUND_EFFECTS_CHANGE_EVENT, listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function playChime(kind: ChimeKind): void {
  if (typeof window === 'undefined' || !isSoundEffectsEnabled()) return;
  const engine = getChimeEngine();
  if (!engine) return;
  const ctx = engine.context;

  try {
    clearTimeout(engine.idleTimer);
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      void ctx.resume().catch(() => {});
    }
    const baseTime = ctx.currentTime;
    for (const note of CHIME_RECIPES[kind]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = baseTime + note.delay;
      const attackEnd = start + Math.min(0.012, note.duration * 0.25);
      const end = start + note.duration;

      osc.type = note.type;
      osc.frequency.setValueAtTime(note.freq, start);
      if (note.endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(note.endFreq, end);
      }

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(note.gain, attackEnd);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
        engine.sounding--;
        restWhenSilent(engine);
      };
      osc.start(start);
      osc.stop(end + 0.01);
      engine.sounding++;
    }
  } catch {
    restWhenSilent(engine);
  }
}
