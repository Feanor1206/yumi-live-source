'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  clampPetOffset,
  computeEyeLook,
  DRAG_THRESHOLD_PX,
  PET_SIZE,
  type PetEyeLook,
  type PetFacing,
  type PetOffset,
  type PetViewport,
} from '@/features/yumi/pet-state';
import { rigTransform } from './yumi-rig-transform';

const CENTER_LOOK: PetEyeLook = { x: 0, y: 0 };
const LOOK_EPSILON = 0.015;

type DragSession = {
  pointerId: number;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
  lastOffset: PetOffset;
  moved: boolean;
};

export function readViewport(): PetViewport {
  if (typeof window === 'undefined') return { width: 1280, height: 800 };
  return { width: window.innerWidth, height: window.innerHeight };
}

function readReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function readFinePointer(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(pointer: fine)').matches;
}

function readPageVisible(): boolean {
  if (typeof document === 'undefined') return true;
  return document.visibilityState === 'visible';
}

export function usePetEnvironment() {
  const [viewport, setViewport] = useState<PetViewport>(readViewport);
  const [reducedMotion, setReducedMotion] = useState<boolean>(readReducedMotion);
  const [finePointer, setFinePointer] = useState<boolean>(readFinePointer);
  const [pageVisible, setPageVisible] = useState<boolean>(readPageVisible);

  useEffect(() => {
    const onResize = () => setViewport(readViewport());
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => setReducedMotion(event.matches);
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const media = window.matchMedia('(pointer: fine)');
    const onChange = (event: MediaQueryListEvent) => setFinePointer(event.matches);
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => setPageVisible(readPageVisible());
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  return { viewport, reducedMotion, finePointer, pageVisible };
}

export function usePetEyeTrack({
  enabled,
  facing,
  offset,
  viewport,
  size = PET_SIZE,
}: {
  enabled: boolean;
  facing: PetFacing;
  offset: PetOffset;
  viewport: PetViewport;
  size?: number;
}) {
  // Gaze is presentation only. Keep the pet, bubble and chat out of the
  // pointer frame loop; the only thing that changes is this rig's transform.
  const rigRef = useRef<HTMLSpanElement>(null);
  const lastLook = useRef<PetEyeLook>(CENTER_LOOK);
  const geometry = useRef({ offset, viewport, size, facing });

  const paintLook = useCallback((look: PetEyeLook) => {
    lastLook.current = look;
    if (rigRef.current) {
      const x = geometry.current.facing === 'left' ? -look.x : look.x;
      rigRef.current.style.transform = rigTransform(x, look.y);
    }
  }, []);

  useEffect(() => {
    const flipped = geometry.current.facing !== facing;
    geometry.current = { offset, viewport, size, facing };
    if (flipped && enabled) paintLook(lastLook.current);
  }, [enabled, facing, offset, viewport, size, paintLook]);

  const resetLook = useCallback(() => {
    if (lastLook.current !== CENTER_LOOK) paintLook(CENTER_LOOK);
  }, [paintLook]);

  useEffect(() => {
    if (!enabled) return undefined;

    let rafId: number | null = null;
    let pendingX = 0;
    let pendingY = 0;

    const commitLook = () => {
      rafId = null;
      const { offset, viewport, size } = geometry.current;
      const next = computeEyeLook(pendingX, pendingY, offset, viewport, size);
      const prev = lastLook.current;
      if (Math.abs(next.x - prev.x) > LOOK_EPSILON || Math.abs(next.y - prev.y) > LOOK_EPSILON) {
        paintLook(next);
      }
    };

    const handleLeave = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      resetLook();
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      pendingX = event.clientX;
      pendingY = event.clientY;
      if (rafId === null) {
        rafId = window.requestAnimationFrame(commitLook);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', handleLeave);
    document.documentElement.addEventListener('pointerleave', handleLeave);
    window.addEventListener('blur', handleLeave);

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', handleLeave);
      document.documentElement.removeEventListener('pointerleave', handleLeave);
      window.removeEventListener('blur', handleLeave);
      resetLook();
    };
  }, [enabled, paintLook, resetLook]);

  return { rigRef, resetLook };
}

export function usePetDrag({
  offset,
  viewport,
  size = PET_SIZE,
  onDragStart,
  onMove,
  onDrop,
}: {
  offset: PetOffset;
  viewport: PetViewport;
  size?: number;
  onDragStart: () => void;
  onMove: (next: PetOffset, facing?: PetFacing) => void;
  onDrop: (finalOffset: PetOffset) => void;
}) {
  const [isDragging, setIsDragging] = useState(false);
  const [dragDir, setDragDir] = useState<PetFacing>('left');
  const dragRef = useRef<DragSession | null>(null);
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);

  const clearSuppressTimer = () => {
    if (suppressTimerRef.current !== null) {
      window.clearTimeout(suppressTimerRef.current);
      suppressTimerRef.current = null;
    }
  };

  useEffect(() => clearSuppressTimer, []);

  const consumeSuppressedClick = (): boolean => {
    if (!suppressClickRef.current) return false;
    clearSuppressTimer();
    suppressClickRef.current = false;
    return true;
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    clearSuppressTimer();
    suppressClickRef.current = false;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: offset.x,
      originY: offset.y,
      lastOffset: offset,
      moved: false,
    };
    if (typeof event.currentTarget.setPointerCapture === 'function') {
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic pointer events in test environments may not register a pointerId.
      }
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      drag.moved = true;
      setIsDragging(true);
      onDragStart();
    }

    const next = clampPetOffset({ x: drag.originX + dx, y: drag.originY + dy }, viewport, { size });
    drag.lastOffset = next;
    const nextFacing: PetFacing | undefined = dx < -2 ? 'left' : dx > 2 ? 'right' : undefined;
    if (nextFacing) setDragDir(nextFacing);
    onMove(next, nextFacing);
  };

  const finishDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;

    if (
      event.type !== 'lostpointercapture'
      && typeof event.currentTarget.hasPointerCapture === 'function'
      && typeof event.currentTarget.releasePointerCapture === 'function'
    ) {
      try {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore synthetic release mismatches.
      }
    }

    if (drag.moved) {
      setIsDragging(false);
      if (event.type === 'pointerup') {
        clearSuppressTimer();
        suppressClickRef.current = true;
        suppressTimerRef.current = window.setTimeout(() => {
          suppressTimerRef.current = null;
          suppressClickRef.current = false;
        }, 0);
      }
      onDrop(drag.lastOffset);
    }
  };

  return {
    isDragging,
    dragDir,
    consumeSuppressedClick,
    dragHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finishDrag,
      onPointerCancel: finishDrag,
      onLostPointerCapture: finishDrag,
    },
  };
}
