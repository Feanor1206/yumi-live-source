const storageKey = 'bislama.exercise-settings';

export function readExerciseSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    return { allow_listen: raw.allow_listen !== false, allow_speak: raw.allow_speak !== false };
  } catch {
    return { allow_listen: true, allow_speak: true };
  }
}

export function disableExercise(setting: 'allow_listen' | 'allow_speak') {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ ...readExerciseSettings(), [setting]: false }));
  } catch { /* The preference may be unavailable in private browsing. */ }
}
