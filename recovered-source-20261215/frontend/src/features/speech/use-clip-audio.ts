'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { recordDailyQuestProgress } from '@/features/learn/daily-quests';

export type PlaybackRate = 1 | 0.75;

export type ToggleClipAudioOptions = {
  rate?: PlaybackRate;
  loop?: boolean;
  onEnded?: () => void;
};

type PitchPreservingAudio = HTMLAudioElement & {
  preservesPitch?: boolean;
  mozPreservesPitch?: boolean;
  webkitPreservesPitch?: boolean;
};

export function applyPlaybackRate(audio: HTMLAudioElement | null, rate: PlaybackRate): void {
  if (!audio) return;
  const target = audio as PitchPreservingAudio;
  try {
    target.defaultPlaybackRate = rate;
    target.playbackRate = rate;
  } catch {
    // Ignore playbackRate assignment errors in restricted environments.
  }
  try {
    if ('preservesPitch' in target) target.preservesPitch = true;
    if ('mozPreservesPitch' in target) target.mozPreservesPitch = true;
    if ('webkitPreservesPitch' in target) target.webkitPreservesPitch = true;
  } catch {
    // Ignore readonly pitch properties in older browsers or jsdom.
  }
}

function detachAndPause(audio: HTMLAudioElement | null): void {
  if (!audio) return;
  audio.onended = null;
  audio.onerror = null;
  try {
    audio.loop = false;
  } catch {
    // Ignore loop reset errors in test mocks.
  }
  audio.pause();
}

export function useClipAudio() {
  const [playingUrl, setPlayingUrl] = useState<string | null>(null);
  const [playingRate, setPlayingRate] = useState<PlaybackRate | null>(null);
  const [looping, setLoopingState] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeUrlRef = useRef<string | null>(null);
  const activeRateRef = useRef<PlaybackRate | null>(null);
  const loopingRef = useRef(false);

  const setLooping = useCallback((next: boolean | ((previous: boolean) => boolean)) => {
    setLoopingState((prev) => {
      const resolved = typeof next === 'function' ? next(prev) : next;
      loopingRef.current = resolved;
      if (audioRef.current) {
        try {
          audioRef.current.loop = resolved;
        } catch {
          // Ignore loop update errors in test mocks.
        }
      }
      return resolved;
    });
  }, []);

  const stop = useCallback(() => {
    detachAndPause(audioRef.current);
    audioRef.current = null;
    activeUrlRef.current = null;
    activeRateRef.current = null;
    setPlayingUrl(null);
    setPlayingRate(null);
  }, []);

  useEffect(() => () => {
    detachAndPause(audioRef.current);
    audioRef.current = null;
    activeUrlRef.current = null;
    activeRateRef.current = null;
  }, []);

  const toggle = useCallback((url?: string | null, options?: ToggleClipAudioOptions) => {
    if (!url || typeof Audio === 'undefined') return;
    const requestedRate: PlaybackRate = options?.rate === 0.75 ? 0.75 : 1;
    const isSameUrl = activeUrlRef.current === url && Boolean(audioRef.current);
    const isSameRate = options?.rate === undefined || activeRateRef.current === requestedRate;

    if (isSameUrl && isSameRate) {
      stop();
      return;
    }

    detachAndPause(audioRef.current);
    audioRef.current = null;
    activeUrlRef.current = null;
    activeRateRef.current = null;

    const effectiveLoop = options?.loop !== undefined ? options.loop : loopingRef.current;
    if (options?.loop !== undefined && options.loop !== loopingRef.current) {
      loopingRef.current = options.loop;
      setLoopingState(options.loop);
    }

    const audio = new Audio(url);
    applyPlaybackRate(audio, requestedRate);
    try {
      audio.loop = effectiveLoop;
    } catch {
      // Ignore loop assignment errors in test mocks.
    }

    audioRef.current = audio;
    activeUrlRef.current = url;
    activeRateRef.current = requestedRate;
    setPlayingUrl(url);
    setPlayingRate(requestedRate);

    const clearIfCurrent = () => {
      if (audioRef.current !== audio) return;
      detachAndPause(audio);
      audioRef.current = null;
      activeUrlRef.current = null;
      activeRateRef.current = null;
      setPlayingUrl(null);
      setPlayingRate(null);
    };

    audio.onended = () => {
      if (audioRef.current !== audio) return;
      if (loopingRef.current || audio.loop) return;
      clearIfCurrent();
      options?.onEnded?.();
    };
    audio.onerror = clearIfCurrent;

    try {
      recordDailyQuestProgress('audio');
    } catch {
      // Ignore quest tracking failures in isolated environments.
    }

    try {
      void Promise.resolve(audio.play()).catch(clearIfCurrent);
    } catch {
      clearIfCurrent();
    }
  }, [stop]);

  return { playingUrl, playingRate, looping, setLooping, toggle, stop };
}
