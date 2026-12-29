'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type PetAnimation =
  | 'idle'
  | 'hop'
  | 'joy'
  | 'combo'
  | 'land'
  | 'encourage'
  | 'curious'
  | 'listen';

export type ActiveBurst = { id: number; combo: boolean };
export type StatusWhisperTrigger = 'shy' | 'flying';
export type ActiveToast =
  | { kind: 'reaction'; whisperIndex: number; path: string }
  | { kind: 'status'; trigger: StatusWhisperTrigger; path: string };

export const TALK_DURATION_MS = 1300;
const BURST_DURATION_MS = 800;
const SETTLE_DELAY_MS = 2800;
const WHISPER_DURATION_MS = 2800;
const BLINK_MIN_DELAY_MS = 3400;
const BLINK_MAX_DELAY_MS = 5600;
const BLINK_DURATION_MS = 140;

function clearTimer(ref: { current: number | null }): void {
  if (ref.current !== null) {
    window.clearTimeout(ref.current);
    ref.current = null;
  }
}

export function usePetTimers({
  pathname,
  hasInitialChatRequest,
  onSettle,
}: {
  pathname: string;
  hasInitialChatRequest: boolean;
  onSettle: () => void;
}) {
  const [anim, setAnim] = useState<PetAnimation>(() => (hasInitialChatRequest ? 'joy' : 'idle'));
  const [activeBurst, setActiveBurst] = useState<ActiveBurst | null>(null);
  const [activeToast, setActiveToast] = useState<ActiveToast | null>(null);
  const [isTalking, setIsTalking] = useState(() => hasInitialChatRequest);
  const [prevPath, setPrevPath] = useState(pathname);

  if (prevPath !== pathname) {
    setPrevPath(pathname);
    if (isTalking) setIsTalking(false);
    if (activeToast !== null) setActiveToast(null);
  }

  const hadInitialChatRequestRef = useRef(hasInitialChatRequest);
  const prevPathnameRef = useRef(pathname);
  const onSettleRef = useRef(onSettle);
  const animTimerRef = useRef<number | null>(null);
  const burstTimerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const whisperTimerRef = useRef<number | null>(null);
  const talkTimerRef = useRef<number | null>(null);

  useEffect(() => {
    onSettleRef.current = onSettle;
  });

  useEffect(() => {
    if (!hadInitialChatRequestRef.current) return;
    animTimerRef.current = window.setTimeout(() => {
      animTimerRef.current = null;
      setAnim('idle');
    }, 520);
    talkTimerRef.current = window.setTimeout(() => {
      talkTimerRef.current = null;
      setIsTalking(false);
    }, TALK_DURATION_MS);
  }, []);

  useEffect(() => {
    if (prevPathnameRef.current === pathname) return;
    prevPathnameRef.current = pathname;
    clearTimer(whisperTimerRef);
    clearTimer(talkTimerRef);
  }, [pathname]);

  useEffect(() => () => {
    clearTimer(animTimerRef);
    clearTimer(burstTimerRef);
    clearTimer(settleTimerRef);
    clearTimer(whisperTimerRef);
    clearTimer(talkTimerRef);
  }, []);

  const triggerAnim = useCallback((nextAnim: PetAnimation, durationMs: number) => {
    clearTimer(animTimerRef);
    setAnim(nextAnim);
    animTimerRef.current = window.setTimeout(() => {
      animTimerRef.current = null;
      setAnim('idle');
    }, durationMs);
  }, []);

  const triggerBurst = useCallback((combo: boolean) => {
    clearTimer(burstTimerRef);
    setActiveBurst((prev) => ({ id: (prev?.id ?? 0) + 1, combo }));
    burstTimerRef.current = window.setTimeout(() => {
      burstTimerRef.current = null;
      setActiveBurst(null);
    }, BURST_DURATION_MS);
  }, []);

  const scheduleSettle = useCallback((delayMs = SETTLE_DELAY_MS) => {
    clearTimer(settleTimerRef);
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null;
      onSettleRef.current();
    }, delayMs);
  }, []);

  const triggerTalk = useCallback((durationMs = TALK_DURATION_MS) => {
    clearTimer(talkTimerRef);
    setIsTalking(true);
    talkTimerRef.current = window.setTimeout(() => {
      talkTimerRef.current = null;
      setIsTalking(false);
    }, durationMs);
  }, []);

  const showReactionWhisper = useCallback((whisperIndex: number, path: string) => {
    clearTimer(whisperTimerRef);
    setActiveToast({ kind: 'reaction', whisperIndex, path });
    triggerTalk();
    whisperTimerRef.current = window.setTimeout(() => {
      whisperTimerRef.current = null;
      setActiveToast(null);
    }, WHISPER_DURATION_MS);
  }, [triggerTalk]);

  const showStatusWhisper = useCallback((trigger: StatusWhisperTrigger, path: string) => {
    clearTimer(whisperTimerRef);
    setActiveToast({ kind: 'status', trigger, path });
    triggerTalk();
    whisperTimerRef.current = window.setTimeout(() => {
      whisperTimerRef.current = null;
      setActiveToast(null);
    }, WHISPER_DURATION_MS);
  }, [triggerTalk]);

  const clearWhisper = useCallback((predicate?: (toast: ActiveToast) => boolean) => {
    clearTimer(whisperTimerRef);
    if (!predicate) {
      setActiveToast(null);
      return;
    }
    setActiveToast((prev) => (prev && predicate(prev) ? null : prev));
  }, []);

  const resetForRest = useCallback(() => {
    clearTimer(animTimerRef);
    clearTimer(burstTimerRef);
    clearTimer(settleTimerRef);
    clearTimer(whisperTimerRef);
    clearTimer(talkTimerRef);
    setAnim('idle');
    setActiveBurst(null);
    setActiveToast(null);
    setIsTalking(false);
  }, []);

  return {
    anim,
    activeBurst,
    activeToast,
    isTalking,
    triggerAnim,
    triggerBurst,
    scheduleSettle,
    triggerTalk,
    showReactionWhisper,
    showStatusWhisper,
    clearWhisper,
    resetForRest,
  };
}

export function usePetBlink(blinkEnabled: boolean): boolean {
  const [isBlinking, setIsBlinking] = useState(false);
  const [prevBlinkEnabled, setPrevBlinkEnabled] = useState(blinkEnabled);
  const blinkCloseTimerRef = useRef<number | null>(null);

  if (prevBlinkEnabled !== blinkEnabled) {
    setPrevBlinkEnabled(blinkEnabled);
    if (!blinkEnabled && isBlinking) {
      setIsBlinking(false);
    }
  }

  useEffect(() => {
    if (!blinkEnabled) return undefined;

    let cancelled = false;
    let delayTimerId: number | null = null;

    const scheduleNextBlink = () => {
      const delayMs = BLINK_MIN_DELAY_MS
        + Math.round(Math.random() * (BLINK_MAX_DELAY_MS - BLINK_MIN_DELAY_MS));
      delayTimerId = window.setTimeout(() => {
        delayTimerId = null;
        if (cancelled) return;
        setIsBlinking(true);
        clearTimer(blinkCloseTimerRef);
        blinkCloseTimerRef.current = window.setTimeout(() => {
          blinkCloseTimerRef.current = null;
          if (cancelled) return;
          setIsBlinking(false);
          scheduleNextBlink();
        }, BLINK_DURATION_MS);
      }, delayMs);
    };

    scheduleNextBlink();

    return () => {
      cancelled = true;
      if (delayTimerId !== null) {
        window.clearTimeout(delayTimerId);
      }
      clearTimer(blinkCloseTimerRef);
    };
  }, [blinkEnabled]);

  return blinkEnabled && isBlinking;
}
