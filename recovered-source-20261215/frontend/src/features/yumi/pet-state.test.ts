// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import en from '@/i18n/messages/en.json';
import viMessages from '@/i18n/messages/vi.json';
import fixture from '@/mocks/sample-import.json';
import {
  emitYumiReaction,
  openYumiChat,
  subscribeYumiChatOpen,
  subscribeYumiReaction,
  YUMI_CHAT_OPEN_EVENT,
  YUMI_REACTION_EVENT,
  type YumiChatOpenPayload,
  type YumiReactionPayload,
} from './pet-events';
import {
  clampPetOffset,
  classifyFocusedElement,
  computeAnchoredCoords,
  computeBubblePlacement,
  computeEyeLook,
  computeWalkDurationMs,
  createInitialPetState,
  deriveCharacterPresentation,
  DRAG_THRESHOLD_PX,
  EYE_LOOK_RADIUS_PX,
  PET_COMBO_THRESHOLD,
  PET_COMBO_WINDOW_MS,
  PET_MARGIN,
  PET_PREFS_STORAGE_KEY,
  PET_SIZE,
  pickNextRoamOffset,
  pickYumiWhisper,
  readPetPreferences,
  savePetPreferences,
  shouldAutoRestPath,
  VERIFIED_PET_PHRASES,
  WALK_MAX_DURATION_MS,
  WALK_MIN_DURATION_MS,
  willTriggerPetCombo,
  yumiPetReducer,
  type YumiWhisperTrigger,
} from './pet-state';

const DEFAULT_PREFS = { resting: false, offsetX: 0, offsetY: 0 };

describe('pet geometry & clamping', () => {
  it('exports expected sizing constants', () => {
    expect(PET_SIZE).toBe(72);
    expect(PET_MARGIN).toBe(16);
    expect(DRAG_THRESHOLD_PX).toBe(6);
  });

  it('keeps the pet on screen at widths of 320, 390 and 1440 pixels', () => {
    const viewports = [
      { width: 320, height: 568 },
      { width: 390, height: 844 },
      { width: 1440, height: 900 },
    ];

    for (const viewport of viewports) {
      const maxLeft = viewport.width - PET_SIZE - PET_MARGIN * 2;
      const maxUp = viewport.height - PET_SIZE - PET_MARGIN * 2;

      const farLeftTop = clampPetOffset({ x: -5000, y: -5000 }, viewport);
      expect(farLeftTop).toEqual({ x: -maxLeft, y: -maxUp });
      const leftEdge = viewport.width - PET_MARGIN - PET_SIZE + farLeftTop.x;
      const topEdge = viewport.height - PET_MARGIN - PET_SIZE + farLeftTop.y;
      expect(leftEdge).toBe(PET_MARGIN);
      expect(topEdge).toBe(PET_MARGIN);

      const farRightBottom = clampPetOffset({ x: 300, y: 200 }, viewport);
      expect(farRightBottom).toEqual({ x: 0, y: 0 });
      expect(Object.is(farRightBottom.x, -0)).toBe(false);
      expect(Object.is(farRightBottom.y, -0)).toBe(false);
    }
  });

  it('handles tiny viewports and non-finite offsets safely', () => {
    expect(clampPetOffset({ x: -50, y: -50 }, { width: 80, height: 80 })).toEqual({ x: 0, y: 0 });
    expect(clampPetOffset({ x: Number.NaN, y: Number.POSITIVE_INFINITY }, { width: 390, height: 844 })).toEqual({
      x: 0,
      y: 0,
    });
    expect(
      clampPetOffset({ x: -200, y: -900 }, { width: 390, height: 844 }, { topMargin: 72 }),
    ).toEqual({ x: -200, y: -(844 - PET_SIZE - PET_MARGIN - 72) });
  });

  it('roams along bottom/side perches, stays clamped, and flips facing toward travel direction', () => {
    const viewports = [
      { width: 320, height: 568 },
      { width: 390, height: 844 },
      { width: 1440, height: 900 },
    ];

    for (const viewport of viewports) {
      const fromRight = pickNextRoamOffset({ x: 0, y: 0 }, viewport, 1);
      expect(fromRight.offset.x).toBeLessThan(0);
      expect(fromRight.facing).toBe('left');
      expect(clampPetOffset(fromRight.offset, viewport)).toEqual(fromRight.offset);

      const maxLeft = -(viewport.width - PET_SIZE - PET_MARGIN * 2);
      const fromLeft = pickNextRoamOffset({ x: maxLeft, y: 0 }, viewport, 2);
      expect(fromLeft.offset.x).toBeGreaterThan(maxLeft);
      expect(fromLeft.facing).toBe('right');
      expect(clampPetOffset(fromLeft.offset, viewport)).toEqual(fromLeft.offset);
    }
  });

  it('avoids center content when roaming on desktop across repeated hops', () => {
    const desktop = { width: 1440, height: 900 };
    const maxLeftSpan = desktop.width - PET_SIZE - PET_MARGIN * 2;
    let current = { x: -600, y: -420 };

    for (let step = 0; step < 20; step += 1) {
      const next = pickNextRoamOffset(current, desktop, step);
      expect(clampPetOffset(next.offset, desktop)).toEqual(next.offset);
      const inHorizontalCenter = next.offset.x < -24 && next.offset.x > -maxLeftSpan + 24;
      if (inHorizontalCenter) {
        expect(next.offset.y).toBeGreaterThanOrEqual(-14);
      }
      if (next.offset.x > current.x) expect(next.facing).toBe('right');
      if (next.offset.x < current.x) expect(next.facing).toBe('left');
      current = next.offset;
    }
  });

  it('computes smart bubble placement and anchored viewport coordinates without clipping', () => {
    const desktop = { width: 1440, height: 900 };
    expect(computeBubblePlacement({ x: 0, y: 0 }, desktop)).toEqual({
      vertical: 'above',
      horizontal: 'left',
    });
    expect(computeBubblePlacement({ x: 0, y: -800 }, desktop)).toEqual({
      vertical: 'below',
      horizontal: 'left',
    });
    expect(computeBubblePlacement({ x: -1300, y: 0 }, desktop)).toEqual({
      vertical: 'above',
      horizontal: 'right',
    });
    expect(computeBubblePlacement({ x: -108, y: 0 }, { width: 320, height: 568 })).toEqual({
      vertical: 'above',
      horizontal: 'center',
    });

    const aboveDesktop = computeAnchoredCoords({ x: 0, y: 0 }, desktop, 296, 280, PET_SIZE);
    expect(aboveDesktop).toEqual({
      x: 1440 - PET_MARGIN - 296,
      y: -(PET_MARGIN + PET_SIZE + 12),
      vertical: 'above',
      horizontal: 'left',
    });

    const belowTop = computeAnchoredCoords({ x: 0, y: -800 }, desktop, 296, 280, PET_SIZE);
    expect(belowTop.vertical).toBe('below');
    expect(belowTop.x).toBeGreaterThanOrEqual(12);
    expect(belowTop.x + 296).toBeLessThanOrEqual(desktop.width - 12);
    expect(belowTop.y).toBeGreaterThanOrEqual(12);

    const mobileLeft = computeAnchoredCoords({ x: -286, y: 0 }, { width: 390, height: 844 }, 296, 280, PET_SIZE);
    expect(mobileLeft.horizontal).toBe('right');
    expect(mobileLeft.x).toBeGreaterThanOrEqual(12);
    expect(mobileLeft.x + 296).toBeLessThanOrEqual(390 - 12);

    const restingPill = computeAnchoredCoords({ x: 0, y: 0 }, { width: 390, height: 844 }, 232, 96, 44);
    expect(restingPill.vertical).toBe('above');
    expect(restingPill.y).toBe(-(PET_MARGIN + 44 + 12));
  });

  it('computes pure-math cursor eye-tracking look vectors within [-1, 1] over the look radius', () => {
    const viewport = { width: 1440, height: 900 };
    const offset = { x: 0, y: 0 };
    const centerX = viewport.width - PET_MARGIN - PET_SIZE / 2;
    const centerY = viewport.height - PET_MARGIN - PET_SIZE / 2;

    expect(EYE_LOOK_RADIUS_PX).toBe(280);

    const atCenter = computeEyeLook(centerX, centerY, offset, viewport);
    expect(atCenter).toEqual({ x: 0, y: 0 });
    expect(Object.is(atCenter.x, -0)).toBe(false);
    expect(Object.is(atCenter.y, -0)).toBe(false);

    expect(computeEyeLook(centerX - 140, centerY, offset, viewport)).toEqual({ x: -0.5, y: 0 });
    expect(computeEyeLook(centerX, centerY - 140, offset, viewport)).toEqual({ x: 0, y: -0.5 });
    expect(computeEyeLook(centerX - 280, centerY, offset, viewport)).toEqual({ x: -1, y: 0 });
    expect(computeEyeLook(centerX + 500, centerY, offset, viewport)).toEqual({ x: 1, y: 0 });

    // A 3-4-5 triangle gives a unit vector of (−0.6, −0.8).
    const farDiag = computeEyeLook(centerX - 600, centerY - 800, offset, viewport);
    expect(farDiag).toEqual({ x: -0.6, y: -0.8 });
    expect(Math.hypot(farDiag.x, farDiag.y)).toBeLessThanOrEqual(1.001);

    const movedOffset = { x: -300, y: -200 };
    expect(computeEyeLook(centerX - 300, centerY - 200, movedOffset, viewport)).toEqual({ x: 0, y: 0 });
    expect(computeEyeLook(centerX - 300 + 280, centerY - 200, movedOffset, viewport)).toEqual({ x: 1, y: 0 });

    expect(computeEyeLook(Number.NaN, 100, offset, viewport)).toEqual({ x: 0, y: 0 });
    expect(computeEyeLook(100, Number.POSITIVE_INFINITY, offset, viewport)).toEqual({ x: 0, y: 0 });
    expect(computeEyeLook(100, 100, offset, { width: 0, height: 0 })).toEqual({ x: 0, y: 0 });
  });

  it('computes natural Euclidean walk durations clamped to 420..1100ms', () => {
    expect(WALK_MIN_DURATION_MS).toBe(420);
    expect(WALK_MAX_DURATION_MS).toBe(1100);

    const still = computeWalkDurationMs({ x: -50, y: -10 }, { x: -50, y: -10 });
    const shortHop = computeWalkDurationMs({ x: 0, y: 0 }, { x: -40, y: 0 });
    const mediumHop = computeWalkDurationMs({ x: 0, y: 0 }, { x: -60, y: -80 });
    const longHop = computeWalkDurationMs({ x: 0, y: 0 }, { x: -240, y: -100 });
    const hugeHop = computeWalkDurationMs({ x: 0, y: 0 }, { x: -1200, y: -800 });

    expect(still).toBe(420);
    expect(shortHop).toBeGreaterThan(still);
    expect(mediumHop).toBe(640);
    expect(longHop).toBeGreaterThan(mediumHop);
    expect(longHop).toBeLessThanOrEqual(1100);
    expect(hugeHop).toBe(1100);
    expect(computeWalkDurationMs({ x: Number.NaN, y: 0 }, { x: Number.POSITIVE_INFINITY, y: 0 })).toBe(420);
  });

  it('threads responsive activePetSize (96 desktop / 78 mobile) through roam, placement, and eye-look math', () => {
    const desktop = { width: 1280, height: 800 };
    const mobile = { width: 390, height: 844 };

    const desktopRoam = pickNextRoamOffset({ x: -5000, y: 0 }, desktop, 1, 96);
    expect(clampPetOffset(desktopRoam.offset, desktop, { size: 96 })).toEqual(desktopRoam.offset);
    expect(desktopRoam.offset.x).toBeGreaterThanOrEqual(-(desktop.width - 96 - PET_MARGIN * 2));

    const mobileRoam = pickNextRoamOffset({ x: -5000, y: 0 }, mobile, 2, 78);
    expect(clampPetOffset(mobileRoam.offset, mobile, { size: 78 })).toEqual(mobileRoam.offset);
    expect(mobileRoam.offset.x).toBeGreaterThanOrEqual(-(mobile.width - 78 - PET_MARGIN * 2));

    // Near the top edge, a 96px pet has less headroom above it than a 72px pet.
    // At y = −550, the two sprites have 162px and 138px of headroom.
    expect(computeBubblePlacement({ x: 0, y: -550 }, desktop, { bubbleHeight: 140, size: 72 }).vertical).toBe('above');
    expect(computeBubblePlacement({ x: 0, y: -550 }, desktop, { bubbleHeight: 140, size: 96 }).vertical).toBe('below');

    const center96X = desktop.width - PET_MARGIN - 96 / 2;
    const center96Y = desktop.height - PET_MARGIN - 96 / 2;
    expect(computeEyeLook(center96X, center96Y, { x: 0, y: 0 }, desktop, 96)).toEqual({ x: 0, y: 0 });
    expect(computeEyeLook(center96X - 140, center96Y, { x: 0, y: 0 }, desktop, 96)).toEqual({ x: -0.5, y: 0 });

    const center78X = mobile.width - PET_MARGIN - 78 / 2;
    const center78Y = mobile.height - PET_MARGIN - 78 / 2;
    expect(computeEyeLook(center78X, center78Y, { x: 0, y: 0 }, mobile, 78)).toEqual({ x: 0, y: 0 });
  });
});

describe('pet mood, pose, combo reducer & auto-rest routes', () => {
  it('triggers super-celebration combo on 3 rapid pets within 4 seconds and matches willTriggerPetCombo', () => {
    let state = createInitialPetState();
    expect(state.mood).toBe('idle');
    expect(state.pose).toBe('wave');

    expect(willTriggerPetCombo(state.recentPetTimestamps, 1_000)).toBe(false);
    state = yumiPetReducer(state, { type: 'PET', now: 1_000, openBubble: true });
    expect(state.petCount).toBe(1);
    expect(state.comboActive).toBe(false);
    expect(state.mood).toBe('happy');
    expect(state.pose).toBe('proud');
    expect(state.bubbleOpen).toBe(true);
    expect(state.lastTrigger).toBe('pet');
    expect(state.burstId).toBe(1);

    expect(willTriggerPetCombo(state.recentPetTimestamps, 2_500)).toBe(false);
    state = yumiPetReducer(state, { type: 'PET', now: 2_500 });
    expect(state.petCount).toBe(2);
    expect(state.comboActive).toBe(false);
    expect(state.burstId).toBe(2);

    const comboNow = 1_000 + PET_COMBO_WINDOW_MS;
    expect(willTriggerPetCombo(state.recentPetTimestamps, comboNow)).toBe(true);
    state = yumiPetReducer(state, { type: 'PET', now: comboNow });
    expect(state.petCount).toBe(PET_COMBO_THRESHOLD);
    expect(state.comboActive).toBe(true);
    expect(state.comboCount).toBe(1);
    expect(state.mood).toBe('happy');
    expect(state.pose).toBe('proud');
    expect(state.lastTrigger).toBe('combo');
    expect(state.burstId).toBe(3);

    state = yumiPetReducer(state, { type: 'SETTLE' });
    expect(state.mood).toBe('idle');
    expect(state.pose).toBe('wave');
    expect(state.comboActive).toBe(false);
  });

  it('does not trigger combo when 3 pets span longer than the 4s window', () => {
    let state = createInitialPetState();
    state = yumiPetReducer(state, { type: 'PET', now: 0 });
    state = yumiPetReducer(state, { type: 'PET', now: 2_000 });
    expect(willTriggerPetCombo(state.recentPetTimestamps, PET_COMBO_WINDOW_MS + 1)).toBe(false);
    state = yumiPetReducer(state, { type: 'PET', now: PET_COMBO_WINDOW_MS + 1 });
    expect(state.petCount).toBe(3);
    expect(state.comboActive).toBe(false);
    expect(state.comboCount).toBe(0);
    expect(state.lastTrigger).toBe('pet');
  });

  it('handles cross-app reactions, roaming, rest/wake, and route change deterministically', () => {
    let state = createInitialPetState();

    state = yumiPetReducer(state, { type: 'REACT', reaction: 'celebrate', phrase: 'Halo!' });
    expect(state.mood).toBe('happy');
    expect(state.pose).toBe('proud');
    expect(state.lastTrigger).toBe('celebrate');
    expect(state.customPhrase).toBe('Halo!');
    expect(state.burstId).toBe(1);

    state = yumiPetReducer(state, { type: 'REACT', reaction: 'listen' });
    expect(state.mood).toBe('listening');
    expect(state.pose).toBe('listen');
    expect(state.customPhrase).toBeNull();

    state = yumiPetReducer(state, { type: 'REACT', reaction: 'encourage' });
    expect(state.mood).toBe('curious');
    expect(state.pose).toBe('curious');
    expect(state.lastTrigger).toBe('encourage');

    const petReactA = yumiPetReducer(state, { type: 'REACT', reaction: 'pet', phrase: 'Tankyu tumas!' });
    const petReactB = yumiPetReducer(state, { type: 'REACT', reaction: 'pet', phrase: 'Tankyu tumas!' });
    expect(petReactA).toEqual(petReactB);
    expect(petReactA.customPhrase).toBe('Tankyu tumas!');

    state = yumiPetReducer(state, { type: 'PET', now: 100, openBubble: true });
    state = yumiPetReducer(state, { type: 'REACT', reaction: 'celebrate', phrase: 'Halo!' });
    expect(state.bubbleOpen).toBe(true);
    expect(state.customPhrase).toBe('Halo!');

    state = yumiPetReducer(state, { type: 'ROUTE_CHANGE' });
    expect(state.bubbleOpen).toBe(false);
    expect(state.customPhrase).toBeNull();
    expect(state.lastTrigger).toBe('route');
    expect(state.comboActive).toBe(false);

    state = yumiPetReducer(state, { type: 'ROAM', offset: { x: -80, y: -4 }, facing: 'left' });
    expect(state.mood).toBe('roaming');
    expect(state.pose).toBe('wave');
    expect(state.offset).toEqual({ x: -80, y: -4 });
    expect(state.facing).toBe('left');
    expect(state.lastTrigger).toBe('roam');

    state = yumiPetReducer(state, { type: 'REST' });
    expect(state.resting).toBe(true);
    expect(state.mood).toBe('resting');
    expect(state.pose).toBe('wave');
    expect(state.bubbleOpen).toBe(false);

    const whileResting = yumiPetReducer(state, { type: 'ROAM', offset: { x: -20, y: 0 }, facing: 'right' });
    expect(whileResting.offset).toEqual({ x: -80, y: -4 });

    state = yumiPetReducer(state, { type: 'WAKE' });
    expect(state.resting).toBe(false);
    expect(state.mood).toBe('idle');
    expect(state.lastTrigger).toBe('route');
  });

  it('auto-rests on active /session/* routes and wakes on /session/*/done and other routes', () => {
    expect(shouldAutoRestPath('/vi/session/0190-abc')).toBe(true);
    expect(shouldAutoRestPath('/en/session/0190-abc/')).toBe(true);
    expect(shouldAutoRestPath('/session/123')).toBe(true);
    expect(shouldAutoRestPath('/vi/session/123?step=2')).toBe(true);

    expect(shouldAutoRestPath('/vi/session/0190-abc/done')).toBe(false);
    expect(shouldAutoRestPath('/en/session/0190-abc/done/')).toBe(false);
    expect(shouldAutoRestPath('/vi')).toBe(false);
    expect(shouldAutoRestPath('/en')).toBe(false);
    expect(shouldAutoRestPath('/vi/learn')).toBe(false);
    expect(shouldAutoRestPath('/en/play')).toBe(false);
    expect(shouldAutoRestPath('/vi/sessions')).toBe(false);
  });

  it('derives character expression and activity across all interaction and privacy modes', () => {
    const idle = createInitialPetState();
    expect(deriveCharacterPresentation(idle, { isDragging: false, focusMode: 'none' })).toEqual({
      expression: 'idle',
      activity: 'perched',
    });

    expect(deriveCharacterPresentation(idle, { isDragging: true, focusMode: 'password' })).toEqual({
      expression: 'excited',
      activity: 'flying',
    });

    const happyPet = yumiPetReducer(idle, { type: 'PET', now: 100 });
    expect(deriveCharacterPresentation(happyPet, { isDragging: false, focusMode: 'password' })).toEqual({
      expression: 'shy',
      activity: 'perched',
    });
    expect(
      deriveCharacterPresentation({ ...idle, mood: 'shy' }, { isDragging: false, focusMode: 'none' }),
    ).toEqual({
      expression: 'shy',
      activity: 'perched',
    });

    const resting = yumiPetReducer(idle, { type: 'REST' });
    expect(deriveCharacterPresentation(resting, { isDragging: false, focusMode: 'none' })).toEqual({
      expression: 'sleepy',
      activity: 'sleeping',
    });
    expect(deriveCharacterPresentation(idle, { isDragging: false, focusMode: 'none', resting: true })).toEqual({
      expression: 'sleepy',
      activity: 'sleeping',
    });

    expect(deriveCharacterPresentation(happyPet, { isDragging: false, focusMode: 'none' })).toEqual({
      expression: 'happy',
      activity: 'petted',
    });

    let comboState = yumiPetReducer(idle, { type: 'PET', now: 1_000 });
    comboState = yumiPetReducer(comboState, { type: 'PET', now: 1_500 });
    comboState = yumiPetReducer(comboState, { type: 'PET', now: 2_000 });
    expect(deriveCharacterPresentation(comboState, { isDragging: false, focusMode: 'none' })).toEqual({
      expression: 'excited',
      activity: 'celebrating',
    });

    const celebrateState = yumiPetReducer(idle, { type: 'REACT', reaction: 'celebrate' });
    expect(deriveCharacterPresentation(celebrateState, { isDragging: false, focusMode: 'none' })).toEqual({
      expression: 'excited',
      activity: 'celebrating',
    });

    const roaming = yumiPetReducer(idle, { type: 'ROAM', offset: { x: -80, y: 0 }, facing: 'left' });
    expect(deriveCharacterPresentation(roaming, { isDragging: false, focusMode: 'none' })).toEqual({
      expression: 'curious',
      activity: 'walking',
    });

    const listening = yumiPetReducer(idle, { type: 'REACT', reaction: 'listen' });
    expect(deriveCharacterPresentation(listening, { isDragging: false, focusMode: 'none' })).toEqual({
      expression: 'listening',
      activity: 'perched',
    });

    expect(deriveCharacterPresentation(idle, { isDragging: false, focusMode: 'text' })).toEqual({
      expression: 'curious',
      activity: 'perched',
    });

    const curious = yumiPetReducer(idle, { type: 'REACT', reaction: 'curious' });
    expect(deriveCharacterPresentation(curious, { isDragging: false, focusMode: 'none' })).toEqual({
      expression: 'curious',
      activity: 'perched',
    });

    expect(
      deriveCharacterPresentation({ ...idle, mood: 'typing' }, { isDragging: false, focusMode: 'none' }),
    ).toEqual({
      expression: 'curious',
      activity: 'perched',
    });
  });

  it('classifies focused DOM elements safely without type casts', () => {
    expect(classifyFocusedElement(null)).toBe('none');
    expect(classifyFocusedElement(new EventTarget())).toBe('none');

    const passwordInput = document.createElement('input');
    passwordInput.type = 'password';
    expect(classifyFocusedElement(passwordInput)).toBe('password');

    for (const type of ['text', 'email', 'search', 'url', 'tel', 'number']) {
      const input = document.createElement('input');
      input.type = type;
      expect(classifyFocusedElement(input)).toBe('text');
    }

    const defaultInput = document.createElement('input');
    expect(classifyFocusedElement(defaultInput)).toBe('text');

    for (const type of ['checkbox', 'radio', 'button', 'submit', 'range', 'file']) {
      const input = document.createElement('input');
      input.type = type;
      expect(classifyFocusedElement(input)).toBe('none');
    }

    const textarea = document.createElement('textarea');
    expect(classifyFocusedElement(textarea)).toBe('text');

    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    expect(classifyFocusedElement(editable)).toBe('text');

    const editableEmpty = document.createElement('div');
    editableEmpty.setAttribute('contenteditable', '');
    expect(classifyFocusedElement(editableEmpty)).toBe('text');

    const nonEditable = document.createElement('div');
    nonEditable.setAttribute('contenteditable', 'false');
    expect(classifyFocusedElement(nonEditable)).toBe('none');

    const button = document.createElement('button');
    expect(classifyFocusedElement(button)).toBe('none');
  });

  it('handles classifyFocusedElement safely during SSR when DOM globals are absent', () => {
    vi.stubGlobal('HTMLInputElement', undefined);
    vi.stubGlobal('HTMLTextAreaElement', undefined);
    vi.stubGlobal('HTMLElement', undefined);
    try {
      expect(classifyFocusedElement(new EventTarget())).toBe('none');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('Bislama messages from Yumi', () => {
  it('only emits Bislama phrases sourced directly from sample-import.json with valid i18n keys', () => {
    const fixtureBiNormalized = new Set(
      fixture.concepts
        .filter((concept) => concept.status === 'published')
        .flatMap((concept) =>
          concept.expressions
            .filter((expr) => expr.lang === 'bi' && expr.is_primary)
            .map((expr) => expr.text.trim().toLowerCase()),
        ),
    );

    expect(VERIFIED_PET_PHRASES.length).toBeGreaterThanOrEqual(5);

    const routes = ['/vi', '/vi/learn', '/en/play/memory', '/vi/assistant', '/vi/words', '/vi/dictionary', '/vi/profile'];
    const triggers: readonly YumiWhisperTrigger[] = [
      'route',
      'celebrate',
      'encourage',
      'listen',
      'curious',
      'pet',
      'combo',
      'roam',
      'shy',
      'flying',
    ];

    for (const route of routes) {
      for (const trigger of triggers) {
        for (const index of [-2, 0, 1, 2, 5, Number.NaN]) {
          const viWhisper = pickYumiWhisper(route, 'vi', trigger, index);
          const enWhisper = pickYumiWhisper(route, 'en', trigger, index);

          const strippedBi = viWhisper.bislama.replace(/[!?.]+$/, '').toLowerCase();
          const hasExactOrQuestion = fixtureBiNormalized.has(viWhisper.bislama.toLowerCase())
            || fixtureBiNormalized.has(strippedBi);
          expect(hasExactOrQuestion, `unverified Bislama phrase: ${viWhisper.bislama}`).toBe(true);

          expect(viWhisper.messageKey in en.pet).toBe(true);
          expect(viWhisper.messageKey in viMessages.pet).toBe(true);
          expect(viWhisper.gloss.length).toBeGreaterThan(0);
          expect(enWhisper.gloss.length).toBeGreaterThan(0);
          expect(viWhisper.gloss).not.toBe(enWhisper.gloss);
        }
      }
    }

    expect(pickYumiWhisper('/vi/login', 'vi', 'shy', 0).messageKey).toBe('shyWhisper');
    expect(pickYumiWhisper('/en/login', 'en', 'flying', 0).messageKey).toBe('flyingWhisper');
    expect(viMessages.pet.shyWhisper).toBe('Mình che mắt rồi nha, cứ nhập mật khẩu thoải mái!');
    expect(en.pet.shyWhisper).toBe('Covering my eyes — type your password safely!');
    expect(viMessages.pet.flyingWhisper).toBe('Weee! Bay lên nào!');
    expect(en.pet.flyingWhisper).toBe("Wheee! Let's fly!");
  });
});

describe('safe localStorage pet preferences', () => {
  it('round-trips valid preferences and sanitizes non-finite values', () => {
    const store = new Map<string, string>();
    const memoryStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };

    expect(readPetPreferences(memoryStorage)).toEqual(DEFAULT_PREFS);
    expect(savePetPreferences({ resting: true, offsetX: -120, offsetY: -44 }, memoryStorage)).toBe(true);
    expect(readPetPreferences(memoryStorage)).toEqual({ resting: true, offsetX: -120, offsetY: -44 });

    expect(savePetPreferences({ resting: false, offsetX: Number.NaN, offsetY: -0 }, memoryStorage)).toBe(true);
    const sanitized = readPetPreferences(memoryStorage);
    expect(sanitized).toEqual({ resting: false, offsetX: 0, offsetY: 0 });
    expect(Object.is(sanitized.offsetY, -0)).toBe(false);
  });

  it('guards against malformed JSON, partial payloads, SSR null storage, and throwing private-mode storage', () => {
    expect(readPetPreferences(null)).toEqual(DEFAULT_PREFS);
    expect(savePetPreferences({ resting: true, offsetX: -10, offsetY: 0 }, null)).toBe(false);

    const malformedStorage = {
      getItem: () => '{not-json',
    };
    expect(readPetPreferences(malformedStorage)).toEqual(DEFAULT_PREFS);

    const invalidTypesStorage = {
      getItem: () => JSON.stringify({ resting: 'yes', offsetX: 'bad', offsetY: null }),
    };
    expect(readPetPreferences(invalidTypesStorage)).toEqual(DEFAULT_PREFS);

    const throwingStorage = {
      getItem: () => {
        throw new DOMException('Blocked in private mode', 'SecurityError');
      },
      setItem: () => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      },
    };
    expect(readPetPreferences(throwingStorage)).toEqual(DEFAULT_PREFS);
    expect(savePetPreferences({ resting: true, offsetX: -10, offsetY: -5 }, throwingStorage)).toBe(false);

    expect(PET_PREFS_STORAGE_KEY).toBe('yumi:pet-prefs:v1');

    window.localStorage.removeItem(PET_PREFS_STORAGE_KEY);
    expect(readPetPreferences()).toEqual(DEFAULT_PREFS);
    expect(savePetPreferences({ resting: true, offsetX: -48, offsetY: -12 })).toBe(true);
    expect(readPetPreferences()).toEqual({ resting: true, offsetX: -48, offsetY: -12 });
    window.localStorage.removeItem(PET_PREFS_STORAGE_KEY);
  });
});

describe('Yumi reaction event bus', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('delivers typed reactions and cleans up listeners on unsubscribe', () => {
    const received: YumiReactionPayload[] = [];
    const unsubscribe = subscribeYumiReaction((payload) => {
      received.push(payload);
    });

    emitYumiReaction('celebrate');
    emitYumiReaction('encourage', { phrase: 'Mi oraet!' });
    emitYumiReaction('listen');
    emitYumiReaction('curious');
    emitYumiReaction('pet');

    expect(received).toEqual([
      { reaction: 'celebrate' },
      { reaction: 'encourage', phrase: 'Mi oraet!' },
      { reaction: 'listen' },
      { reaction: 'curious' },
      { reaction: 'pet' },
    ]);

    window.dispatchEvent(new CustomEvent(YUMI_REACTION_EVENT, { detail: { reaction: 'unknown' } }));
    window.dispatchEvent(new CustomEvent(YUMI_REACTION_EVENT, { detail: { reaction: 'celebrate', phrase: 42 } }));
    window.dispatchEvent(new Event(YUMI_REACTION_EVENT));
    expect(received).toHaveLength(5);

    unsubscribe();
    emitYumiReaction('celebrate');
    expect(received).toHaveLength(5);
  });

  it('is an SSR-safe no-op when window is undefined', () => {
    vi.stubGlobal('window', undefined);
    const handler = vi.fn();
    const unsubscribe = subscribeYumiReaction(handler);
    emitYumiReaction('celebrate', { phrase: 'Halo!' });
    unsubscribe();
    expect(handler).not.toHaveBeenCalled();
  });
});

describe('Yumi open-chat event bus', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('dispatches monotonic requestIds, validates payloads, and cleans up on unsubscribe', () => {
    const received: YumiChatOpenPayload[] = [];
    const unsubscribe = subscribeYumiChatOpen((payload) => {
      received.push(payload);
    });

    const id1 = openYumiChat();
    const id2 = openYumiChat({ query: 'halo' });
    const id3 = openYumiChat({ mode: 'coach' });
    const id4 = openYumiChat({ query: 'solwota', mode: 'ask' });
    const id5 = openYumiChat({ mode: 'quiz' });

    expect(id1).toBeGreaterThanOrEqual(1);
    expect(id2).toBe(id1 + 1);
    expect(id3).toBe(id2 + 1);
    expect(id4).toBe(id3 + 1);
    expect(id5).toBe(id4 + 1);

    expect(received).toEqual([
      { requestId: id1 },
      { requestId: id2, query: 'halo' },
      { requestId: id3, mode: 'coach' },
      { requestId: id4, query: 'solwota', mode: 'ask' },
      { requestId: id5, mode: 'quiz' },
    ]);

    window.dispatchEvent(new Event(YUMI_CHAT_OPEN_EVENT));
    window.dispatchEvent(new CustomEvent(YUMI_CHAT_OPEN_EVENT, { detail: null }));
    window.dispatchEvent(new CustomEvent(YUMI_CHAT_OPEN_EVENT, { detail: { requestId: Number.NaN } }));
    window.dispatchEvent(new CustomEvent(YUMI_CHAT_OPEN_EVENT, { detail: { requestId: Number.POSITIVE_INFINITY } }));
    window.dispatchEvent(new CustomEvent(YUMI_CHAT_OPEN_EVENT, { detail: { requestId: '1' } }));
    window.dispatchEvent(new CustomEvent(YUMI_CHAT_OPEN_EVENT, { detail: { requestId: 99, mode: 'invalid' } }));
    window.dispatchEvent(new CustomEvent(YUMI_CHAT_OPEN_EVENT, { detail: { requestId: 100, query: 42 } }));
    expect(received).toHaveLength(5);

    unsubscribe();
    const id6 = openYumiChat({ query: 'tankyu', mode: 'ask' });
    expect(id6).toBe(id5 + 1);
    expect(received).toHaveLength(5);
  });

  it('returns 0 and no-ops safely during SSR when window is undefined', () => {
    vi.stubGlobal('window', undefined);
    const handler = vi.fn();
    const unsubscribe = subscribeYumiChatOpen(handler);
    expect(openYumiChat({ query: 'halo', mode: 'ask' })).toBe(0);
    unsubscribe();
    expect(handler).not.toHaveBeenCalled();
  });
});
