import { useCallback } from 'react';

const SPRING_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

const lessonMotion = {
  'yumi-question': {
    duration: 240,
    keyframes: [
      { opacity: .01, transform: 'translate3d(0, 10px, 0)' },
      { opacity: 1, transform: 'translate3d(0, 0, 0)' },
    ],
  },
  'yumi-feedback': {
    duration: 220,
    keyframes: [
      { opacity: .01, transform: 'translate3d(0, 8px, 0) scale(.985)' },
      { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
    ],
  },
  'yumi-result': {
    duration: 280,
    keyframes: [
      { opacity: .01, transform: 'translate3d(0, 12px, 0) scale(.97)' },
      { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
    ],
  },
};

export function useLessonMotion(name: keyof typeof lessonMotion) {
  return useCallback((element: HTMLElement | null) => {
    if (!element || typeof element.animate !== 'function' || typeof window.matchMedia !== 'function') return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (preference.matches) return;

    const { duration, keyframes } = lessonMotion[name];
    const animation = element.animate(keyframes, { id: name, duration, easing: SPRING_EASING });
    function cancelIfReduced(event: MediaQueryListEvent) {
      if (event.matches) animation.cancel();
    }
    preference.addEventListener('change', cancelIfReduced);

    return () => {
      preference.removeEventListener('change', cancelIfReduced);
      animation.cancel();
    };
  }, [name]);
}
