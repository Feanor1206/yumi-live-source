'use client';

import '@/app/styles/yumi-character.css';
import '@/app/styles/yumi-pet.css';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useId, useReducer, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { AssistantMode, YumiPose } from '@/features/assistant/types';
import type { YumiChatOpenPayload } from '@/features/yumi/pet-events';
import {
  clampPetOffset,
  classifyFocusedElement,
  computeAnchoredCoords,
  computeWalkDurationMs,
  createInitialPetState,
  deriveCharacterPresentation,
  PET_MARGIN,
  pickNextRoamOffset,
  pickYumiWhisper,
  readPetPreferences,
  savePetPreferences,
  shouldAutoRestPath,
  willTriggerPetCombo,
  yumiPetReducer,
  type PetOffset,
  type YumiFocusMode,
  type YumiPetState,
} from '@/features/yumi/pet-state';
import { usePathname } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/routing';
import { readViewport, usePetDrag, usePetEnvironment, usePetEyeTrack } from './use-pet-drag';
import { usePetInteractions, type FocusTracker } from './use-pet-interactions';
import { TALK_DURATION_MS, usePetBlink, usePetTimers } from './use-pet-timers';
import { YumiPetBubble, YumiPetChatLoading, YumiPetMover, YumiPetWhisper } from './yumi-pet-views';

const YumiPetChat = dynamic(
  () => import('./yumi-pet-chat').then((mod) => mod.YumiPetChat),
  { ssr: false, loading: () => <YumiPetChatLoading /> },
);

type ChatDialogState = { open: boolean; query: string; mode: AssistantMode; requestKey: number };

const BUBBLE_MAX_WIDTH = 296;
const BUBBLE_SAFE_HEIGHT = 280;
const WHISPER_MAX_WIDTH = 232;
const WHISPER_SAFE_HEIGHT = 96;
const PET_DESKTOP_SIZE = 96;
const PET_COMPACT_SIZE = 78;
const PET_COMPACT_BREAKPOINT = 1180;
const REST_PILL_SIZE = 60;
const DEFAULT_WALK_DURATION_MS = 640;

function getActivePetSize(viewportWidth: number): number {
  return viewportWidth < PET_COMPACT_BREAKPOINT ? PET_COMPACT_SIZE : PET_DESKTOP_SIZE;
}

function initPetState(wakeOnInit: boolean): YumiPetState {
  const prefs = readPetPreferences();
  const initialViewport = readViewport();
  const clamped = clampPetOffset(
    { x: prefs.offsetX, y: prefs.offsetY },
    initialViewport,
    { size: getActivePetSize(initialViewport.width) },
  );
  return createInitialPetState({ resting: wakeOnInit ? false : prefs.resting, offset: clamped });
}

function readInitialFocusMode(): YumiFocusMode {
  return typeof document === 'undefined' ? 'none' : classifyFocusedElement(document.activeElement);
}

export function YumiPet({
  initialChatRequest = null,
  onMounted,
}: {
  initialChatRequest?: YumiChatOpenPayload | null;
  onMounted?: () => void;
} = {}) {
  const t = useTranslations('pet');
  const locale = useLocale();
  const appLocale: AppLocale = locale === 'en' ? 'en' : 'vi';
  const pathname = usePathname() || '/';
  const bubbleId = useId();
  const chatDialogId = useId();
  const titleId = useId();
  const messageId = useId();

  const [state, dispatch] = useReducer(yumiPetReducer, Boolean(initialChatRequest), initPetState);
  const { viewport, reducedMotion, finePointer, pageVisible } = usePetEnvironment();
  const [focusState, setFocusState] = useState<FocusTracker>(() => ({ mode: readInitialFocusMode(), path: pathname }));
  const [sessionWakePath, setSessionWakePath] = useState<string | null>(() => (
    initialChatRequest && shouldAutoRestPath(pathname) ? pathname : null
  ));
  const [chatState, setChatState] = useState<ChatDialogState>(() => (
    initialChatRequest
      ? { open: true, query: initialChatRequest.query ?? '', mode: initialChatRequest.mode ?? 'ask', requestKey: 1 }
      : { open: false, query: '', mode: 'ask', requestKey: 0 }
  ));
  const [chatPose, setChatPose] = useState<YumiPose | undefined>(undefined);
  const [prevPath, setPrevPath] = useState(pathname);
  const [walkDurationMs, setWalkDurationMs] = useState(DEFAULT_WALK_DURATION_MS);

  if (prevPath !== pathname) {
    setPrevPath(pathname);
    if (chatState.open) setChatState((prev) => ({ ...prev, open: false }));
    if (chatPose !== undefined) setChatPose(undefined);
    if (sessionWakePath !== null && sessionWakePath !== pathname) setSessionWakePath(null);
  }

  const moverRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const primaryActionRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const restButtonRef = useRef<HTMLButtonElement>(null);
  const chatBackdropRef = useRef<HTMLDivElement>(null);
  const prevPathnameRef = useRef(pathname);
  const hadInitialChatRequestRef = useRef(Boolean(initialChatRequest));
  const onMountedRef = useRef(onMounted);
  const wasBubbleOpenRef = useRef(false);
  const pendingFocusRef = useRef<'rest' | 'trigger' | null>(null);
  const lastChatPoseRef = useRef<YumiPose | undefined>(undefined);
  const lastChatBeatRef = useRef<number | null>(null);

  const autoRest = shouldAutoRestPath(pathname);
  const effectiveResting = (autoRest && sessionWakePath !== pathname) || state.resting;
  const isChatOpen = !effectiveResting && chatState.open;
  const isBubbleOpen = !effectiveResting && !isChatOpen && state.bubbleOpen;
  const activePetSize = getActivePetSize(viewport.width);
  const clampedOffset = clampPetOffset(state.offset, viewport, { size: activePetSize });
  const effectiveOffset: PetOffset = effectiveResting ? { x: 0, y: 0 } : clampedOffset;
  const focusMode: YumiFocusMode = focusState.path === pathname ? focusState.mode : 'none';

  const handleSettle = useCallback(() => dispatch({ type: 'SETTLE' }), []);
  const timers = usePetTimers({ pathname, hasInitialChatRequest: Boolean(initialChatRequest), onSettle: handleSettle });
  const {
    anim, activeBurst, activeToast, isTalking, triggerAnim, triggerBurst,
    scheduleSettle, triggerTalk, showStatusWhisper, clearWhisper, resetForRest,
  } = timers;

  const closeChatState = useCallback(() => {
    lastChatPoseRef.current = undefined;
    lastChatBeatRef.current = null;
    setChatPose(undefined);
    setChatState((prev) => (prev.open ? { ...prev, open: false } : prev));
  }, []);

  const { isDragging, dragDir, consumeSuppressedClick, dragHandlers } = usePetDrag({
    offset: clampedOffset,
    viewport,
    size: activePetSize,
    onDragStart: () => {
      if (isBubbleOpen) dispatch({ type: 'CLOSE_BUBBLE' });
      if (isChatOpen) closeChatState();
      showStatusWhisper('flying', pathname);
    },
    onMove: (next, facing) => dispatch({ type: 'MOVE', offset: next, facing }),
    onDrop: (finalOffset) => {
      clearWhisper((toast) => toast.kind === 'status' && toast.trigger === 'flying');
      triggerAnim('land', 360);
      savePetPreferences({ resting: state.resting, offsetX: finalOffset.x, offsetY: finalOffset.y });
    },
  });

  const presentation = deriveCharacterPresentation(state, { isDragging, focusMode, resting: effectiveResting });
  const effectiveExpression = isChatOpen && presentation.expression === 'idle' && presentation.activity === 'perched'
    ? chatPose === 'listen' ? 'listening' : chatPose === 'proud' ? 'happy' : chatPose === 'curious' ? 'curious' : presentation.expression
    : presentation.expression;

  const eyeTrackEnabled = finePointer && pageVisible && !effectiveResting && !reducedMotion
    && effectiveExpression !== 'shy' && presentation.activity !== 'sleeping';
  const { rigRef, resetLook } = usePetEyeTrack({ enabled: eyeTrackEnabled, facing: state.facing, offset: clampedOffset, viewport, size: activePetSize });

  const blinkEnabled = pageVisible && !effectiveResting && !isChatOpen && !reducedMotion
    && presentation.activity !== 'sleeping'
    && effectiveExpression !== 'happy' && effectiveExpression !== 'excited'
    && effectiveExpression !== 'sleepy' && effectiveExpression !== 'shy';
  const effectiveBlinking = usePetBlink(blinkEnabled);

  usePetInteractions({
    initialChatRequestId: initialChatRequest?.requestId ?? null,
    pathname,
    offset: clampedOffset,
    viewport,
    activePetSize,
    resting: state.resting,
    effectiveResting,
    isDragging,
    isBubbleOpen,
    isChatOpen,
    reducedMotion,
    pageVisible,
    focusMode,
    recentPetTimestamps: state.recentPetTimestamps,
    whisperIndex: state.whisperIndex,
    refs: { bubbleRef, moverRef, triggerRef, chatBackdropRef },
    dispatch,
    timers,
    setFocusState,
    onWakeSessionPath: setSessionWakePath,
    onOpenChatPayload: (payload) => {
      lastChatPoseRef.current = undefined;
      lastChatBeatRef.current = null;
      setChatPose(undefined);
      setChatState((prev) => ({ open: true, query: payload.query ?? '', mode: payload.mode ?? 'ask', requestKey: prev.requestKey + 1 }));
    },
    onWalkDuration: setWalkDurationMs,
    onCloseChat: closeChatState,
    resetLook,
  });

  useEffect(() => {
    onMountedRef.current = onMounted;
  }, [onMounted]);

  useEffect(() => {
    onMountedRef.current?.();
    if (!hadInitialChatRequestRef.current) return;
    const prefs = readPetPreferences();
    if (prefs.resting) {
      const currentViewport = readViewport();
      const clamped = clampPetOffset({ x: prefs.offsetX, y: prefs.offsetY }, currentViewport, { size: getActivePetSize(currentViewport.width) });
      savePetPreferences({ resting: false, offsetX: clamped.x, offsetY: clamped.y });
    }
  }, []);

  useEffect(() => {
    if (prevPathnameRef.current === pathname) return;
    prevPathnameRef.current = pathname;
    pendingFocusRef.current = null;
    lastChatPoseRef.current = undefined;
    lastChatBeatRef.current = null;
    dispatch({ type: 'ROUTE_CHANGE' });
  }, [pathname]);

  useEffect(() => {
    if (isBubbleOpen && !wasBubbleOpenRef.current) {
      (primaryActionRef.current ?? bubbleRef.current)?.focus();
    }
    wasBubbleOpenRef.current = isBubbleOpen;
  }, [isBubbleOpen]);

  useEffect(() => {
    if (pendingFocusRef.current === 'rest' && effectiveResting) {
      pendingFocusRef.current = null;
      restButtonRef.current?.focus();
    } else if (pendingFocusRef.current === 'trigger' && !effectiveResting) {
      pendingFocusRef.current = null;
      triggerRef.current?.focus();
    }
  }, [effectiveResting]);

  const performPet = useCallback((openBubble: boolean) => {
    const now = Date.now();
    const isCombo = willTriggerPetCombo(state.recentPetTimestamps, now);
    clearWhisper();
    dispatch({ type: 'PET', now, openBubble });
    triggerBurst(isCombo);
    triggerAnim(isCombo ? 'combo' : 'joy', isCombo ? 700 : 540);
    triggerTalk();
    scheduleSettle();
  }, [clearWhisper, scheduleSettle, state.recentPetTimestamps, triggerAnim, triggerBurst, triggerTalk]);

  const handleTriggerClick = () => {
    if (consumeSuppressedClick()) return;
    if (isChatOpen) return closeChatState();
    if (isBubbleOpen) return dispatch({ type: 'CLOSE_BUBBLE' });
    performPet(true);
  };

  const handleRoamAction = () => {
    const step = pickNextRoamOffset(clampedOffset, viewport, undefined, activePetSize);
    const nextWalkMs = computeWalkDurationMs(clampedOffset, step.offset);
    setWalkDurationMs(nextWalkMs);
    dispatch({ type: 'ROAM', offset: step.offset, facing: step.facing });
    savePetPreferences({ resting: false, offsetX: step.offset.x, offsetY: step.offset.y });
    triggerAnim('hop', nextWalkMs);
    scheduleSettle(nextWalkMs);
    triggerTalk();
  };

  const handleRest = () => {
    pendingFocusRef.current = effectiveResting ? null : 'rest';
    resetForRest();
    closeChatState();
    resetLook();
    setSessionWakePath(null);
    dispatch({ type: 'REST' });
    savePetPreferences({ resting: true, offsetX: clampedOffset.x, offsetY: clampedOffset.y });
  };

  const handleWake = () => {
    pendingFocusRef.current = effectiveResting ? 'trigger' : null;
    if (autoRest) setSessionWakePath(pathname);
    dispatch({ type: 'WAKE' });
    savePetPreferences({ resting: false, offsetX: clampedOffset.x, offsetY: clampedOffset.y });
    triggerAnim('joy', 520);
  };

  const handleCloseBubble = () => {
    dispatch({ type: 'CLOSE_BUBBLE' });
    triggerRef.current?.focus();
  };

  const handleOpenChatFromBubble = () => {
    dispatch({ type: 'CLOSE_BUBBLE' });
    clearWhisper();
    lastChatPoseRef.current = undefined;
    lastChatBeatRef.current = null;
    setChatPose(undefined);
    setChatState((prev) => ({ open: true, query: '', mode: 'ask', requestKey: prev.requestKey + 1 }));
    triggerAnim('joy', 520);
    triggerTalk();
  };

  const handleBackToPet = useCallback(() => {
    closeChatState();
    performPet(true);
  }, [closeChatState, performPet]);

  const handleCloseChat = useCallback(() => {
    closeChatState();
    triggerRef.current?.focus();
  }, [closeChatState]);

  const handleChatPoseChange = useCallback((pose: YumiPose | undefined) => {
    setChatPose(pose);
    if (lastChatPoseRef.current === pose) return;
    lastChatPoseRef.current = pose;
    if (pose === 'listen') triggerAnim('listen', 540);
    else if (pose === 'proud') {
      triggerAnim('joy', 520);
      triggerBurst(false);
    } else if (pose === 'curious') triggerAnim('curious', 480);
  }, [triggerAnim, triggerBurst]);

  const handleChatBeat = useCallback((value?: number) => {
    if (value !== undefined) {
      if (lastChatBeatRef.current === value) return;
      lastChatBeatRef.current = value;
    }
    triggerTalk(TALK_DURATION_MS);
    triggerAnim('joy', 520);
  }, [triggerAnim, triggerTalk]);

  const whisper = pickYumiWhisper(pathname, locale, state.lastTrigger, state.whisperIndex);
  const headlineBislama = state.customPhrase ?? whisper.bislama;
  const localizedMessage = t(whisper.messageKey);
  const bubbleCoords = isBubbleOpen
    ? computeAnchoredCoords(effectiveOffset, viewport, BUBBLE_MAX_WIDTH, BUBBLE_SAFE_HEIGHT, activePetSize)
    : null;

  const activeStatusTrigger = activeToast?.kind === 'status' && activeToast.path === pathname ? activeToast.trigger : null;
  const showStatusToast = !isBubbleOpen && !isChatOpen && !effectiveResting && activeStatusTrigger !== null;
  const showReactionToast = !isBubbleOpen && !isChatOpen && activeToast?.kind === 'reaction'
    && activeToast.path === pathname && activeToast.whisperIndex === state.whisperIndex && state.lastTrigger !== 'route';
  const showToast = showStatusToast || showReactionToast;
  const statusWhisper = showStatusToast && activeStatusTrigger !== null
    ? pickYumiWhisper(pathname, locale, activeStatusTrigger, state.whisperIndex)
    : null;
  const toastCoords = showToast
    ? computeAnchoredCoords(effectiveOffset, viewport, WHISPER_MAX_WIDTH, WHISPER_SAFE_HEIGHT, effectiveResting ? REST_PILL_SIZE : activePetSize)
    : null;

  const petCenterX = viewport.width - PET_MARGIN - activePetSize / 2 + clampedOffset.x;
  const chatSide: 'left' | 'right' = petCenterX < viewport.width / 2 ? 'left' : 'right';

  return (
    <aside aria-label={t('regionLabel')} className="yumi-pet-stage">
      <YumiPetWhisper
        visible={showToast}
        coords={toastCoords}
        bislama={statusWhisper ? statusWhisper.bislama : headlineBislama}
        message={statusWhisper ? t(statusWhisper.messageKey) : localizedMessage}
        bubbleOpen={isBubbleOpen || isChatOpen}
      />

      <YumiPetMover
        moverRef={moverRef}
        restButtonRef={restButtonRef}
        triggerRef={triggerRef}
        offset={effectiveOffset}
        transitionDuration={!reducedMotion && !isDragging && !effectiveResting ? `${walkDurationMs}ms` : undefined}
        bodyAnimationDuration={anim === 'hop' && !reducedMotion ? `${walkDurationMs}ms` : undefined}
        isDragging={isDragging}
        dragDir={dragDir}
        anim={anim}
        idlePaused={!pageVisible || isBubbleOpen || isChatOpen || isDragging}
        pageVisible={pageVisible}
        effectiveResting={effectiveResting}
        mood={state.mood}
        pose={state.pose}
        facing={state.facing}
        expression={effectiveExpression}
        activity={presentation.activity}
        rigRef={rigRef}
        talking={!effectiveResting && isTalking}
        blinking={effectiveBlinking}
        activeBurst={activeBurst}
        isBubbleOpen={isBubbleOpen}
        isChatOpen={isChatOpen}
        bubbleId={bubbleId}
        chatDialogId={chatDialogId}
        dragHandlers={dragHandlers}
        onTriggerClick={handleTriggerClick}
        onWake={handleWake}
      />

      {isBubbleOpen && bubbleCoords && (
        <YumiPetBubble
          bubbleRef={bubbleRef}
          primaryActionRef={primaryActionRef}
          bubbleId={bubbleId}
          titleId={titleId}
          messageId={messageId}
          coords={bubbleCoords}
          bislama={headlineBislama}
          message={localizedMessage}
          petCount={state.petCount}
          comboActive={state.comboActive}
          onPet={() => performPet(true)}
          onRoam={handleRoamAction}
          onRest={handleRest}
          onClose={handleCloseBubble}
          onOpenChat={handleOpenChatFromBubble}
        />
      )}

      {isChatOpen && (
        <>
          <div ref={chatBackdropRef} className="yumi-pet-chat-backdrop" aria-hidden="true" />
          <YumiPetChat
            dialogId={chatDialogId}
            locale={appLocale}
            side={chatSide}
            initialQuery={chatState.query}
            initialMode={chatState.mode}
            requestKey={chatState.requestKey}
            onBackToPet={handleBackToPet}
            onClose={handleCloseChat}
            onNavigate={closeChatState}
            onPoseChange={handleChatPoseChange}
            onBeat={handleChatBeat}
          />
        </>
      )}
    </aside>
  );
}
