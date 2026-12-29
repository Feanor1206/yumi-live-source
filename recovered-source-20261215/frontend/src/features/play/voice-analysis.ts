const peakCount = 96;
export const minPitch = 65;
export const maxPitch = 450;

export type VoiceShape = {
  duration: number;
  peaks: number[];
  pitch: { time: number; hz: number | null }[];
};

function detectPitch(samples: Float32Array, rate: number) {
  const window = Math.round(rate * .028);
  const hop = Math.round(rate * .024);
  const first = Math.floor(rate / maxPitch);
  const last = Math.ceil(rate / minPitch);
  const similarities = new Float32Array(last + 1);
  const points: VoiceShape['pitch'] = [];
  for (let start = 0; start + window + last <= samples.length; start += hop) {
    let energy = 0;
    for (let j = 0; j < window; j++) energy += samples[start + j] ** 2;
    let hz = null;
    if (energy / window > .00005) {
      let best = 0;
      // Consecutive lag windows share every sample except their two endpoints.
      let shiftedEnergy = 0;
      for (let j = 0; j < window; j++) shiftedEnergy += samples[start + first + j] ** 2;
      for (let lag = first; lag <= last; lag++) {
        const shiftedStart = start + lag;
        if (lag > first) {
          shiftedEnergy += samples[shiftedStart + window - 1] ** 2 - samples[shiftedStart - 1] ** 2;
        }
        let similarity = 0;
        for (let j = 0; j < window; j++) {
          similarity += samples[start + j] * samples[shiftedStart + j];
        }
        similarities[lag] = shiftedEnergy > 0 ? similarity / Math.sqrt(energy * shiftedEnergy) : 0;
        best = Math.max(best, similarities[lag]);
      }
      const threshold = Math.max(.82, best * .95);
      for (let lag = first + 1; lag < last; lag++) {
        const value = similarities[lag];
        if (value < threshold || value < similarities[lag - 1] || value < similarities[lag + 1]) continue;
        hz = rate / lag;
        break;
      }
    }
    points.push({ time: (start + window / 2) / rate, hz });
  }
  return points;
}

export function analyzeVoice(samples: Float32Array, rate: number, withPitch: boolean): VoiceShape | null {
  const window = Math.max(1, Math.round(rate * .01));
  const energy = new Float32Array(Math.ceil(samples.length / window));
  let maxRms = 0;
  for (let frame = 0; frame < energy.length; frame++) {
    const start = frame * window;
    const end = Math.min(samples.length, start + window);
    let sum = 0;
    for (let i = start; i < end; i++) sum += samples[i] ** 2;
    energy[frame] = Math.sqrt(sum / (end - start));
    maxRms = Math.max(maxRms, energy[frame]);
  }
  const threshold = Math.max(.006, maxRms * .08);
  const first = energy.findIndex((rms) => rms >= threshold);
  if (first < 0) return null;
  let last = energy.length - 1;
  while (energy[last] < threshold) last--;
  const voice = samples.subarray(first * window, (last + 1) * window);
  if (voice.length < rate * .06) return null;

  const peaks = [];
  let peakMax = 0;
  for (let bin = 0; bin < peakCount; bin++) {
    const start = Math.floor(bin * voice.length / peakCount);
    const end = Math.floor((bin + 1) * voice.length / peakCount);
    let peak = 0;
    for (let i = start; i < end; i++) peak = Math.max(peak, Math.abs(voice[i]));
    peaks.push(peak);
    peakMax = Math.max(peakMax, peak);
  }
  return {
    duration: voice.length / rate,
    peaks: peaks.map((peak) => peak / peakMax),
    pitch: withPitch ? detectPitch(voice, rate) : [],
  };
}

export async function describeVoice(file: ArrayBuffer, withPitch: boolean, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const context = new OfflineAudioContext(1, 1, 8_000);
  const audio = await context.decodeAudioData(file);
  // Native decode cannot be cancelled, but an abandoned take need not run pitch detection.
  signal?.throwIfAborted();
  return analyzeVoice(audio.getChannelData(0), audio.sampleRate, withPitch);
}

export type VoiceComparisonResult = { reference: VoiceShape; learner: VoiceShape } | 'quiet' | 'error';

// Rehearsals commonly repeat a static reference many times. Keep only compact
// completed reference shapes for this tab; never keep recordings or decoded PCM.
const referenceShapes = new Map<string, { shape: VoiceShape; expiresAt: number }>();
const maxReferences = 4;
const referenceLifetimeMs = 10 * 60_000;

function getReference(key: string) {
  const entry = referenceShapes.get(key);
  if (!entry) return;
  referenceShapes.delete(key);
  if (entry.expiresAt <= Date.now()) return;
  referenceShapes.set(key, entry);
  return entry.shape;
}

function rememberReference(key: string, shape: VoiceShape) {
  referenceShapes.delete(key);
  referenceShapes.set(key, { shape, expiresAt: Date.now() + referenceLifetimeMs });
  if (referenceShapes.size > maxReferences) {
    const oldest = referenceShapes.keys().next();
    if (!oldest.done) referenceShapes.delete(oldest.value);
  }
  return shape;
}

export async function compareVoiceSample(
  clip: Blob,
  sampleUrl: string,
  withPitch: boolean,
  signal?: AbortSignal,
): Promise<VoiceComparisonResult> {
  try {
    signal?.throwIfAborted();
    const key = (withPitch ? 'pitch:' : 'wave:') + sampleUrl;
    const cached = getReference(key);
    let referenceTask: Promise<VoiceShape | null> | VoiceShape;
    if (cached) {
      referenceTask = cached;
    } else {
      const timeout = AbortSignal.timeout(8_000);
      const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
      const response = await fetch(sampleUrl, { signal: combined });
      if (!response.ok) return 'error';
      referenceTask = response.arrayBuffer()
        .then((sample) => describeVoice(sample, withPitch, signal))
        .then((shape) => shape && rememberReference(key, shape));
    }
    const [reference, learner] = await Promise.all([
      referenceTask,
      clip.arrayBuffer().then((recorded) => describeVoice(recorded, withPitch, signal)),
    ]);
    return !reference ? 'error' : !learner ? 'quiet' : { reference, learner };
  } catch {
    return 'error';
  }
}
