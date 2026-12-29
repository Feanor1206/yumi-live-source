export const PET_SIZE = 72;
export const PET_MARGIN = 16;
export const DRAG_THRESHOLD_PX = 6;
export const EYE_LOOK_RADIUS_PX = 280;
export const WALK_MIN_DURATION_MS = 420;
export const WALK_MAX_DURATION_MS = 1100;

const DEFAULT_EDGE_PAD = 12;
const DEFAULT_PANEL_GAP = 12;
const DEFAULT_PANEL_MIN_WIDTH = 200;
const WALK_MS_PER_PX = 2.2;

export type PetOffset = {
  x: number;
  y: number;
};

export type PetEyeLook = {
  x: number;
  y: number;
};

export type PetViewport = {
  width: number;
  height: number;
};

export type PetBoundsOptions = {
  size?: number;
  margin?: number;
  topMargin?: number;
};

export type PetFacing = 'left' | 'right';

export type PetRoamStep = {
  offset: PetOffset;
  facing: PetFacing;
};

export type BubblePlacement = {
  vertical: 'above' | 'below';
  horizontal: 'left' | 'right' | 'center';
};

export type AnchoredCoords = {
  x: number;
  y: number;
  vertical: 'above' | 'below';
  horizontal: 'left' | 'right' | 'center';
};

export type AnchoredPanelOptions = {
  edgePad?: number;
  gap?: number;
  minWidth?: number;
};

export function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

export function finiteOrZero(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

function clamp(value: number, min: number, max: number): number {
  if (value < min) return normalizeZero(min);
  if (value > max) return normalizeZero(max);
  return normalizeZero(value);
}

export function clampPetOffset(
  offset: PetOffset,
  viewport: PetViewport,
  options?: PetBoundsOptions,
): PetOffset {
  const size = Math.max(0, finiteOrZero(options?.size ?? PET_SIZE));
  const margin = Math.max(0, finiteOrZero(options?.margin ?? PET_MARGIN));
  const topMargin = Math.max(0, finiteOrZero(options?.topMargin ?? margin));
  const width = Math.max(0, finiteOrZero(viewport.width));
  const height = Math.max(0, finiteOrZero(viewport.height));

  const maxLeftSpan = Math.max(0, width - size - margin * 2);
  const maxUpSpan = Math.max(0, height - size - margin - topMargin);

  return {
    x: clamp(finiteOrZero(offset.x), -maxLeftSpan, 0),
    y: clamp(finiteOrZero(offset.y), -maxUpSpan, 0),
  };
}

function deriveUnitPair(seed?: number): { u1: number; u2: number } {
  if (seed === undefined || !Number.isFinite(seed)) {
    return { u1: Math.random(), u2: Math.random() };
  }
  if (seed > 0 && seed < 1) {
    return { u1: seed, u2: (seed * 1.61803398875) % 1 };
  }
  const n = Math.floor(Math.abs(seed)) + 1;
  return {
    u1: (n * 0.61803398875) % 1,
    u2: (n * 0.38196601125 + 0.27) % 1,
  };
}

export function pickNextRoamOffset(
  current: PetOffset,
  viewport: PetViewport,
  seed?: number,
  size: number = PET_SIZE,
): PetRoamStep {
  const resolvedSize = Math.max(0, finiteOrZero(size));
  const start = clampPetOffset(current, viewport, { size: resolvedSize });
  const width = Math.max(0, finiteOrZero(viewport.width));
  const height = Math.max(0, finiteOrZero(viewport.height));
  const maxLeftSpan = Math.max(0, width - resolvedSize - PET_MARGIN * 2);
  const maxUpSpan = Math.max(0, height - resolvedSize - PET_MARGIN * 2);

  if (maxLeftSpan < 16) {
    return { offset: start, facing: 'left' };
  }

  const { u1, u2 } = deriveUnitPair(seed);
  const minStep = Math.min(44, Math.max(16, Math.floor(maxLeftSpan * 0.3)));
  const maxStep = Math.min(136, Math.max(minStep, Math.floor(maxLeftSpan * 0.65)));
  const stepX = Math.round(minStep + (maxStep - minStep) * u1);

  const canGoLeft = start.x > -maxLeftSpan + 16;
  const canGoRight = start.x < -16;

  let dir: -1 | 1;
  if (!canGoRight) {
    dir = -1;
  } else if (!canGoLeft) {
    dir = 1;
  } else if (width >= 1024 && start.x < -Math.round(maxLeftSpan * 0.45) && start.x > -maxLeftSpan + 48) {
    dir = start.x < -maxLeftSpan / 2 ? -1 : 1;
  } else {
    dir = u2 < 0.5 ? -1 : 1;
  }

  const targetX = Math.round(start.x + dir * stepX);
  const nearRightEdge = targetX >= -24;
  const nearLeftEdge = targetX <= -maxLeftSpan + 24;

  // Keep the pet near the bottom or, on wide screens, along the side.
  const targetY = width >= 1024 && (nearRightEdge || nearLeftEdge) && u2 > 0.72
    ? -Math.round(24 + u1 * Math.min(96, Math.floor(maxUpSpan * 0.25)))
    : -Math.round(u2 * Math.min(14, maxUpSpan));

  const next = clampPetOffset({ x: targetX, y: targetY }, viewport, { size: resolvedSize });
  const facing: PetFacing = next.x > start.x
    ? 'right'
    : next.x < start.x
      ? 'left'
      : start.x < -maxLeftSpan / 2
        ? 'right'
        : 'left';

  return { offset: next, facing };
}

export function computeBubblePlacement(
  offset: PetOffset,
  viewport: PetViewport,
  options?: { bubbleWidth?: number; bubbleHeight?: number; size?: number },
): BubblePlacement {
  const bubbleWidth = options?.bubbleWidth ?? 264;
  const bubbleHeight = options?.bubbleHeight ?? 204;
  const size = Math.max(0, finiteOrZero(options?.size ?? PET_SIZE));
  const clamped = clampPetOffset(offset, viewport, { size });
  const petRight = viewport.width - PET_MARGIN + clamped.x;
  const petLeft = petRight - size;
  const petTop = viewport.height - PET_MARGIN + clamped.y - size;

  const vertical: 'above' | 'below' = petTop >= bubbleHeight + PET_MARGIN ? 'above' : 'below';

  let horizontal: 'left' | 'right' | 'center' = 'left';
  if (petRight - bubbleWidth >= PET_MARGIN) {
    horizontal = 'left';
  } else if (petLeft + bubbleWidth <= viewport.width - PET_MARGIN) {
    horizontal = 'right';
  } else {
    horizontal = 'center';
  }

  return { vertical, horizontal };
}

export function computeAnchoredCoords(
  offset: PetOffset,
  viewport: PetViewport,
  panelMaxWidth: number,
  panelSafeHeight: number,
  anchorSize: number = PET_SIZE,
  options?: AnchoredPanelOptions,
): AnchoredCoords {
  const edgePad = Math.max(0, finiteOrZero(options?.edgePad ?? DEFAULT_EDGE_PAD));
  const gap = Math.max(0, finiteOrZero(options?.gap ?? DEFAULT_PANEL_GAP));
  const minWidth = Math.max(0, finiteOrZero(options?.minWidth ?? DEFAULT_PANEL_MIN_WIDTH));
  const clamped = clampPetOffset(offset, viewport, { size: anchorSize });
  const panelWidth = Math.min(panelMaxWidth, Math.max(minWidth, viewport.width - edgePad * 2));
  const placement = computeBubblePlacement(clamped, viewport, {
    bubbleWidth: panelWidth,
    bubbleHeight: panelSafeHeight,
    size: anchorSize,
  });

  const petRight = viewport.width - PET_MARGIN + clamped.x;
  const petLeft = petRight - anchorSize;
  const petBottom = viewport.height - PET_MARGIN + clamped.y;
  const petTop = petBottom - anchorSize;

  let rawX: number;
  if (placement.horizontal === 'left') {
    rawX = petRight - panelWidth;
  } else if (placement.horizontal === 'right') {
    rawX = petLeft;
  } else {
    rawX = Math.round((viewport.width - panelWidth) / 2);
  }

  const maxX = Math.max(edgePad, viewport.width - panelWidth - edgePad);
  const x = normalizeZero(Math.round(Math.max(edgePad, Math.min(rawX, maxX))));

  if (placement.vertical === 'above') {
    const distanceFromBottom = Math.max(edgePad, viewport.height - petTop + gap);
    return {
      x,
      y: normalizeZero(-Math.round(distanceFromBottom)),
      vertical: 'above',
      horizontal: placement.horizontal,
    };
  }

  const maxBelowY = Math.max(edgePad, viewport.height - panelSafeHeight - edgePad);
  const y = normalizeZero(Math.round(Math.max(edgePad, Math.min(petBottom + gap, maxBelowY))));
  return {
    x,
    y,
    vertical: 'below',
    horizontal: placement.horizontal,
  };
}

export function computeEyeLook(
  pointerX: number,
  pointerY: number,
  offset: PetOffset,
  viewport: PetViewport,
  size: number = PET_SIZE,
): PetEyeLook {
  if (!Number.isFinite(pointerX) || !Number.isFinite(pointerY)) {
    return { x: 0, y: 0 };
  }
  const width = Math.max(0, finiteOrZero(viewport.width));
  const height = Math.max(0, finiteOrZero(viewport.height));
  if (width === 0 || height === 0) {
    return { x: 0, y: 0 };
  }

  const resolvedSize = Math.max(0, finiteOrZero(size));
  const clamped = clampPetOffset(offset, { width, height }, { size: resolvedSize });
  const centerX = width - PET_MARGIN - resolvedSize / 2 + clamped.x;
  const centerY = height - PET_MARGIN - resolvedSize / 2 + clamped.y;

  const dx = pointerX - centerX;
  const dy = pointerY - centerY;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) {
    return { x: 0, y: 0 };
  }

  const magnitude = Math.min(1, dist / EYE_LOOK_RADIUS_PX);
  const scale = magnitude / dist;
  return {
    x: clamp(Math.round(dx * scale * 1000) / 1000, -1, 1),
    y: clamp(Math.round(dy * scale * 1000) / 1000, -1, 1),
  };
}

export function computeWalkDurationMs(from: PetOffset, to: PetOffset): number {
  const dx = finiteOrZero(to.x) - finiteOrZero(from.x);
  const dy = finiteOrZero(to.y) - finiteOrZero(from.y);
  const dist = Math.hypot(dx, dy);
  return Math.round(clamp(WALK_MIN_DURATION_MS + dist * WALK_MS_PER_PX, WALK_MIN_DURATION_MS, WALK_MAX_DURATION_MS));
}
