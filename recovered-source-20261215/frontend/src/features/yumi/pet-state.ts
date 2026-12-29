import type { YumiPose } from '@/features/assistant/types';
import type { YumiReaction } from './pet-events';
import type { PetFacing, PetOffset } from './pet-geometry';
import type { YumiWhisperTrigger } from './pet-whispers';

export type { YumiPose };

export {
  clampPetOffset,
  computeAnchoredCoords,
  computeBubblePlacement,
  computeEyeLook,
  computeWalkDurationMs,
  DRAG_THRESHOLD_PX,
  EYE_LOOK_RADIUS_PX,
  PET_MARGIN,
  PET_SIZE,
  pickNextRoamOffset,
  WALK_MAX_DURATION_MS,
  WALK_MIN_DURATION_MS,
  type AnchoredCoords,
  type AnchoredPanelOptions,
  type BubblePlacement,
  type PetBoundsOptions,
  type PetEyeLook,
  type PetFacing,
  type PetOffset,
  type PetRoamStep,
  type PetViewport,
} from './pet-geometry';

export {
  PET_PREFS_STORAGE_KEY,
  readPetPreferences,
  savePetPreferences,
  type PetPreferences,
} from './pet-storage';

export {
  pickYumiWhisper,
  shouldAutoRestPath,
  VERIFIED_PET_PHRASES,
  type VerifiedPetPhrase,
  type YumiPetMessageKey,
  type YumiWhisper,
  type YumiWhisperTrigger,
} from './pet-whispers';

export const PET_COMBO_THRESHOLD = 3;
export const PET_COMBO_WINDOW_MS = 4_000;

export type YumiPetMood =
  | 'idle'
  | 'happy'
  | 'curious'
  | 'listening'
  | 'roaming'
  | 'resting'
  | 'shy'
  | 'typing';

export type YumiExpression =
  | 'idle'
  | 'happy'
  | 'curious'
  | 'listening'
  | 'shy'
  | 'excited'
  | 'sleepy';

export type YumiActivity =
  | 'perched'
  | 'walking'
  | 'flying'
  | 'petted'
  | 'celebrating'
  | 'sleeping';

export type YumiFocusMode = 'none' | 'password' | 'text';

export type YumiCharacterPresentationOptions = {
  isDragging: boolean;
  focusMode: YumiFocusMode;
  resting?: boolean;
};

export type YumiCharacterPresentation = {
  expression: YumiExpression;
  activity: YumiActivity;
};

export type YumiPetState = {
  mood: YumiPetMood;
  pose: YumiPose;
  resting: boolean;
  bubbleOpen: boolean;
  offset: PetOffset;
  facing: PetFacing;
  petCount: number;
  recentPetTimestamps: readonly number[];
  comboActive: boolean;
  comboCount: number;
  whisperIndex: number;
  lastTrigger: YumiWhisperTrigger;
  customPhrase: string | null;
  burstId: number;
};

export type YumiPetAction =
  | { type: 'PET'; now: number; openBubble?: boolean }
  | { type: 'REACT'; reaction: YumiReaction; phrase?: string; now?: number }
  | { type: 'ROAM'; offset: PetOffset; facing: PetFacing }
  | { type: 'MOVE'; offset: PetOffset; facing?: PetFacing }
  | { type: 'CLOSE_BUBBLE' }
  | { type: 'REST' }
  | { type: 'WAKE' }
  | { type: 'SETTLE' }
  | { type: 'ROUTE_CHANGE' };

function moodToPose(mood: YumiPetMood): YumiPose {
  switch (mood) {
    case 'happy':
      return 'proud';
    case 'listening':
      return 'listen';
    case 'curious':
    case 'typing':
      return 'curious';
    case 'idle':
    case 'roaming':
    case 'resting':
    case 'shy':
      return 'wave';
  }
}

const TEXT_INPUT_TYPES = new Set(['text', 'email', 'search', 'url', 'tel', 'number']);

export function classifyFocusedElement(target: EventTarget | null): YumiFocusMode {
  if (target === null) return 'none';

  if (typeof HTMLInputElement !== 'undefined' && target instanceof HTMLInputElement) {
    const inputType = target.type.toLowerCase();
    if (inputType === 'password') return 'password';
    if (TEXT_INPUT_TYPES.has(inputType)) return 'text';
    return 'none';
  }

  if (typeof HTMLTextAreaElement !== 'undefined' && target instanceof HTMLTextAreaElement) {
    return 'text';
  }

  if (typeof HTMLElement !== 'undefined' && target instanceof HTMLElement) {
    if (target.isContentEditable) return 'text';
    const editableAttr = target.getAttribute('contenteditable');
    if (editableAttr !== null) {
      const normalized = editableAttr.toLowerCase();
      if (normalized === '' || normalized === 'true' || normalized === 'plaintext-only') {
        return 'text';
      }
    }
  }

  return 'none';
}

export function deriveCharacterPresentation(
  state: YumiPetState,
  options: YumiCharacterPresentationOptions,
): YumiCharacterPresentation {
  if (options.isDragging) {
    return { expression: 'excited', activity: 'flying' };
  }
  if (options.focusMode === 'password' || state.mood === 'shy') {
    return { expression: 'shy', activity: 'perched' };
  }
  const isResting = options.resting ?? (state.resting || state.mood === 'resting');
  if (isResting) {
    return { expression: 'sleepy', activity: 'sleeping' };
  }
  if (state.comboActive || (state.mood === 'happy' && state.lastTrigger === 'celebrate')) {
    return { expression: 'excited', activity: 'celebrating' };
  }
  if (state.mood === 'happy') {
    return { expression: 'happy', activity: 'petted' };
  }
  if (state.mood === 'roaming') {
    return { expression: 'curious', activity: 'walking' };
  }
  if (state.mood === 'listening') {
    return { expression: 'listening', activity: 'perched' };
  }
  if (options.focusMode === 'text' || state.mood === 'curious' || state.mood === 'typing') {
    return { expression: 'curious', activity: 'perched' };
  }
  return { expression: 'idle', activity: 'perched' };
}

function filterComboWindow(recentPetTimestamps: readonly number[], now: number): readonly number[] {
  const safeNow = Number.isFinite(now) ? now : 0;
  return recentPetTimestamps.filter(
    (timestamp) => safeNow - timestamp >= 0 && safeNow - timestamp <= PET_COMBO_WINDOW_MS,
  );
}

export function willTriggerPetCombo(recentPetTimestamps: readonly number[], now: number): boolean {
  return filterComboWindow(recentPetTimestamps, now).length + 1 >= PET_COMBO_THRESHOLD;
}

export function createInitialPetState(options?: {
  resting?: boolean;
  offset?: PetOffset;
}): YumiPetState {
  const resting = options?.resting ?? false;
  const mood: YumiPetMood = resting ? 'resting' : 'idle';
  return {
    mood,
    pose: moodToPose(mood),
    resting,
    bubbleOpen: false,
    offset: options?.offset ?? { x: 0, y: 0 },
    facing: 'left',
    petCount: 0,
    recentPetTimestamps: [],
    comboActive: false,
    comboCount: 0,
    whisperIndex: 0,
    lastTrigger: 'route',
    customPhrase: null,
    burstId: 0,
  };
}

function applyPetAction(state: YumiPetState, now: number, openBubble?: boolean): YumiPetState {
  const safeNow = Number.isFinite(now) ? now : 0;
  const inWindow = filterComboWindow(state.recentPetTimestamps, safeNow);
  const nextTimestamps = [...inWindow, safeNow].slice(-PET_COMBO_THRESHOLD);
  const triggeredCombo = nextTimestamps.length >= PET_COMBO_THRESHOLD;
  const mood: YumiPetMood = 'happy';

  return {
    ...state,
    resting: false,
    mood,
    pose: moodToPose(mood),
    bubbleOpen: openBubble ?? state.bubbleOpen,
    petCount: state.petCount + 1,
    recentPetTimestamps: nextTimestamps,
    comboActive: triggeredCombo,
    comboCount: triggeredCombo ? state.comboCount + 1 : state.comboCount,
    whisperIndex: state.whisperIndex + 1,
    lastTrigger: triggeredCombo ? 'combo' : 'pet',
    customPhrase: null,
    burstId: state.burstId + 1,
  };
}

function reactionToMood(reaction: YumiReaction): YumiPetMood {
  switch (reaction) {
    case 'celebrate':
    case 'pet':
      return 'happy';
    case 'listen':
      return 'listening';
    case 'curious':
    case 'encourage':
      return 'curious';
  }
}

export function yumiPetReducer(state: YumiPetState, action: YumiPetAction): YumiPetState {
  switch (action.type) {
    case 'PET':
      return applyPetAction(state, action.now, action.openBubble);

    case 'REACT': {
      if (action.reaction === 'pet') {
        const petted = applyPetAction(state, action.now ?? 0);
        return action.phrase !== undefined ? { ...petted, customPhrase: action.phrase } : petted;
      }
      const mood = reactionToMood(action.reaction);
      const shouldBurst = action.reaction === 'celebrate';
      return {
        ...state,
        mood: state.resting ? 'resting' : mood,
        pose: state.resting ? moodToPose('resting') : moodToPose(mood),
        comboActive: false,
        whisperIndex: state.whisperIndex + 1,
        lastTrigger: action.reaction,
        customPhrase: action.phrase ?? null,
        burstId: shouldBurst ? state.burstId + 1 : state.burstId,
      };
    }

    case 'ROAM': {
      if (state.resting) return state;
      const mood: YumiPetMood = 'roaming';
      return {
        ...state,
        offset: action.offset,
        facing: action.facing,
        mood,
        pose: moodToPose(mood),
        comboActive: false,
        whisperIndex: state.whisperIndex + 1,
        lastTrigger: 'roam',
        customPhrase: null,
      };
    }

    case 'MOVE':
      return {
        ...state,
        offset: action.offset,
        facing: action.facing ?? state.facing,
      };

    case 'CLOSE_BUBBLE':
      return state.bubbleOpen ? { ...state, bubbleOpen: false } : state;

    case 'REST': {
      const mood: YumiPetMood = 'resting';
      return {
        ...state,
        resting: true,
        bubbleOpen: false,
        mood,
        pose: moodToPose(mood),
        comboActive: false,
      };
    }

    case 'WAKE': {
      const mood: YumiPetMood = 'idle';
      return {
        ...state,
        resting: false,
        mood,
        pose: moodToPose(mood),
        comboActive: false,
        lastTrigger: 'route',
        customPhrase: null,
      };
    }

    case 'SETTLE': {
      if (state.resting) return state;
      const mood: YumiPetMood = 'idle';
      return {
        ...state,
        mood,
        pose: moodToPose(mood),
        comboActive: false,
      };
    }

    case 'ROUTE_CHANGE':
      return {
        ...state,
        bubbleOpen: false,
        comboActive: false,
        lastTrigger: 'route',
        customPhrase: null,
      };
  }
}
