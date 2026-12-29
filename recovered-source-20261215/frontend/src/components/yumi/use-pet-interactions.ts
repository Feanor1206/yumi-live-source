'use client';

import { useEffect, useRef, useState, type Dispatch, type RefObject } from 'react';
import {
  subscribeYumiChatOpen,
  subscribeYumiReaction,
  type YumiChatOpenPayload,
  type YumiReactionPayload,
} from '@/features/yumi/pet-events';
import {
  classifyFocusedElement,
  computeWalkDurationMs,
  pickNextRoamOffset,
  savePetPreferences,
  shouldAutoRestPath,
  willTriggerPetCombo,
  type PetOffset,
  type PetViewport,
  type YumiFocusMode,
  type YumiPetAction,
} from '@/features/yumi/pet-state';
import type { ActiveToast, PetAnimation, StatusWhisperTrigger } from './use-pet-timers';

const ROAM_INTERVAL_MS = 14000;

export type FocusTracker = { mode: YumiFocusMode; path: string };

type PetTimerControls = {
  triggerAnim: (nextAnim: PetAnimation, durationMs: number) => void;
  triggerBurst: (combo: boolean) => void;
  scheduleSettle: (delayMs?: number) => void;
  triggerTalk: (durationMs?: number) => void;
  showReactionWhisper: (whisperIndex: number, path: string) => void;
  showStatusWhisper: (trigger: StatusWhisperTrigger, path: string) => void;
  clearWhisper: (predicate?: (toast: ActiveToast) => boolean) => void;
};

function reactionToAnim(reaction: YumiReactionPayload['reaction']): PetAnimation {
  switch (reaction) {
    case 'celebrate':
    case 'pet':
      return 'joy';
    case 'encourage':
      return 'encourage';
    case 'curious':
      return 'curious';
    case 'listen':
      return 'listen';
  }
}

export function usePetInteractions({
  initialChatRequestId,
  pathname,
  offset,
  viewport,
  activePetSize,
  resting,
  effectiveResting,
  isDragging,
  isBubbleOpen,
  isChatOpen,
  reducedMotion,
  pageVisible,
  focusMode,
  recentPetTimestamps,
  whisperIndex,
  refs,
  dispatch,
  timers,
  setFocusState,
  onWakeSessionPath,
  onOpenChatPayload,
  onWalkDuration,
  onCloseChat,
  resetLook,
}: {
  initialChatRequestId: number | null;
  pathname: string;
  offset: PetOffset;
  viewport: PetViewport;
  activePetSize: number;
  resting: boolean;
  effectiveResting: boolean;
  isDragging: boolean;
  isBubbleOpen: boolean;
  isChatOpen: boolean;
  reducedMotion: boolean;
  pageVisible: boolean;
  focusMode: YumiFocusMode;
  recentPetTimestamps: readonly number[];
  whisperIndex: number;
  refs: {
    bubbleRef: RefObject<HTMLDivElement | null>;
    moverRef: RefObject<HTMLDivElement | null>;
    triggerRef: RefObject<HTMLButtonElement | null>;
    chatBackdropRef: RefObject<HTMLDivElement | null>;
  };
  dispatch: Dispatch<YumiPetAction>;
  timers: PetTimerControls;
  setFocusState: (next: FocusTracker) => void;
  onWakeSessionPath: (path: string) => void;
  onOpenChatPayload: (payload: YumiChatOpenPayload) => void;
  onWalkDuration: (durationMs: number) => void;
  onCloseChat: () => void;
  resetLook: () => void;
}) {
  const [roamCycle, setRoamCycle] = useState(0);
  const lastHandledChatRequestIdRef = useRef<number | null>(initialChatRequestId);

  const latestRef = useRef({
    pathname,
    offset,
    viewport,
    activePetSize,
    resting,
    effectiveResting,
    isBubbleOpen,
    isChatOpen,
    focusMode,
    recentPetTimestamps,
    whisperIndex,
    dispatch,
    timers,
    setFocusState,
    onWakeSessionPath,
    onOpenChatPayload,
    onWalkDuration,
    onCloseChat,
    resetLook,
  });

  useEffect(() => {
    latestRef.current = {
      pathname,
      offset,
      viewport,
      activePetSize,
      resting,
      effectiveResting,
      isBubbleOpen,
      isChatOpen,
      focusMode,
      recentPetTimestamps,
      whisperIndex,
      dispatch,
      timers,
      setFocusState,
      onWakeSessionPath,
      onOpenChatPayload,
      onWalkDuration,
      onCloseChat,
      resetLook,
    };
  });

  useEffect(() => {
    const onFocusIn = (event: FocusEvent) => {
      const nextMode = classifyFocusedElement(event.target);
      const cur = latestRef.current;
      cur.setFocusState({ mode: nextMode, path: cur.pathname });
      if (nextMode === 'password') {
        cur.resetLook();
        if (!cur.effectiveResting && !cur.isBubbleOpen && !cur.isChatOpen) {
          cur.timers.showStatusWhisper('shy', cur.pathname);
        }
      }
    };

    const onFocusOut = (event: FocusEvent) => {
      const nextMode = classifyFocusedElement(event.relatedTarget);
      const cur = latestRef.current;
      cur.setFocusState({ mode: nextMode, path: cur.pathname });
      if (cur.focusMode === 'password' && nextMode !== 'password') {
        cur.timers.clearWhisper((toast) => toast.kind === 'status' && toast.trigger === 'shy');
      }
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  useEffect(() => subscribeYumiChatOpen((payload: YumiChatOpenPayload) => {
    if (lastHandledChatRequestIdRef.current === payload.requestId) return;
    lastHandledChatRequestIdRef.current = payload.requestId;

    const cur = latestRef.current;
    if (shouldAutoRestPath(cur.pathname)) {
      cur.onWakeSessionPath(cur.pathname);
    }
    if (cur.resting || cur.effectiveResting) {
      cur.dispatch({ type: 'WAKE' });
      if (cur.resting) {
        savePetPreferences({ resting: false, offsetX: cur.offset.x, offsetY: cur.offset.y });
      }
    } else if (cur.isBubbleOpen) {
      cur.dispatch({ type: 'CLOSE_BUBBLE' });
    }

    cur.timers.clearWhisper();
    cur.onOpenChatPayload(payload);
    cur.timers.triggerAnim('joy', 520);
    cur.timers.triggerTalk();
  }), []);

  useEffect(() => subscribeYumiReaction((payload: YumiReactionPayload) => {
    const now = Date.now();
    const cur = latestRef.current;
    const isPetCombo = payload.reaction === 'pet'
      && willTriggerPetCombo(cur.recentPetTimestamps, now);
    const nextWhisperIndex = cur.whisperIndex + 1;
    cur.whisperIndex = nextWhisperIndex;

    cur.dispatch({ type: 'REACT', reaction: payload.reaction, phrase: payload.phrase, now });

    if (payload.reaction === 'celebrate' || payload.reaction === 'pet') {
      cur.timers.triggerBurst(isPetCombo);
    }
    if (!cur.effectiveResting) {
      cur.timers.triggerAnim(isPetCombo ? 'combo' : reactionToAnim(payload.reaction), isPetCombo ? 700 : 540);
      if (payload.reaction === 'pet' || cur.isBubbleOpen || cur.isChatOpen) {
        cur.timers.triggerTalk();
      }
    }
    if (!cur.isBubbleOpen && !cur.isChatOpen) {
      cur.timers.showReactionWhisper(nextWhisperIndex, cur.pathname);
    }
    cur.timers.scheduleSettle();
  }), []);

  useEffect(() => {
    if (effectiveResting || isDragging || isBubbleOpen || isChatOpen || reducedMotion || !pageVisible) {
      return undefined;
    }

    const timerId = window.setTimeout(() => {
      const cur = latestRef.current;
      const step = pickNextRoamOffset(cur.offset, cur.viewport, undefined, cur.activePetSize);
      const nextWalkMs = computeWalkDurationMs(cur.offset, step.offset);
      cur.onWalkDuration(nextWalkMs);
      cur.dispatch({ type: 'ROAM', offset: step.offset, facing: step.facing });
      cur.timers.triggerAnim('hop', nextWalkMs);
      cur.timers.scheduleSettle(nextWalkMs);
      setRoamCycle((count) => count + 1);
    }, ROAM_INTERVAL_MS);

    return () => window.clearTimeout(timerId);
  }, [effectiveResting, isDragging, isBubbleOpen, isChatOpen, reducedMotion, pageVisible, roamCycle]);

  const { bubbleRef, moverRef, triggerRef, chatBackdropRef } = refs;

  useEffect(() => {
    if (!isBubbleOpen) return undefined;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        latestRef.current.dispatch({ type: 'CLOSE_BUBBLE' });
        triggerRef.current?.focus();
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (bubbleRef.current?.contains(target) || moverRef.current?.contains(target)) return;
      latestRef.current.dispatch({ type: 'CLOSE_BUBBLE' });
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [isBubbleOpen, bubbleRef, moverRef, triggerRef]);

  useEffect(() => {
    if (!isChatOpen) return undefined;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        latestRef.current.onCloseChat();
        triggerRef.current?.focus();
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      if (chatBackdropRef.current && event.target === chatBackdropRef.current) {
        latestRef.current.onCloseChat();
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [isChatOpen, chatBackdropRef, triggerRef]);
}
