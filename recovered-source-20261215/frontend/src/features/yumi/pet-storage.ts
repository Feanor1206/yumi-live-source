import { finiteOrZero, normalizeZero } from './pet-geometry';

export const PET_PREFS_STORAGE_KEY = 'yumi:pet-prefs:v1';

export type PetPreferences = {
  resting: boolean;
  offsetX: number;
  offsetY: number;
};

const defaultPetPreferences: PetPreferences = {
  resting: false,
  offsetX: 0,
  offsetY: 0,
};

function getBrowserStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readPetPreferences(storage?: Pick<Storage, 'getItem'> | null): PetPreferences {
  const store = storage === undefined ? getBrowserStorage() : storage;
  if (!store) return { ...defaultPetPreferences };
  try {
    const raw = store.getItem(PET_PREFS_STORAGE_KEY);
    if (!raw) return { ...defaultPetPreferences };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return { ...defaultPetPreferences };
    }
    const resting = 'resting' in parsed && typeof parsed.resting === 'boolean'
      ? parsed.resting
      : defaultPetPreferences.resting;
    const offsetX = 'offsetX' in parsed && typeof parsed.offsetX === 'number' && Number.isFinite(parsed.offsetX)
      ? normalizeZero(parsed.offsetX)
      : defaultPetPreferences.offsetX;
    const offsetY = 'offsetY' in parsed && typeof parsed.offsetY === 'number' && Number.isFinite(parsed.offsetY)
      ? normalizeZero(parsed.offsetY)
      : defaultPetPreferences.offsetY;
    return { resting, offsetX, offsetY };
  } catch {
    return { ...defaultPetPreferences };
  }
}

export function savePetPreferences(
  preferences: PetPreferences,
  storage?: Pick<Storage, 'setItem'> | null,
): boolean {
  const store = storage === undefined ? getBrowserStorage() : storage;
  if (!store) return false;
  const sanitized: PetPreferences = {
    resting: Boolean(preferences.resting),
    offsetX: normalizeZero(finiteOrZero(preferences.offsetX)),
    offsetY: normalizeZero(finiteOrZero(preferences.offsetY)),
  };
  try {
    store.setItem(PET_PREFS_STORAGE_KEY, JSON.stringify(sanitized));
    return true;
  } catch {
    return false;
  }
}
