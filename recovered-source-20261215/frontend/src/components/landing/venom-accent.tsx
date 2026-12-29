'use client';

import { useEffect, useRef } from 'react';

/** Move the artwork behind the link so its click target stays put. */
export function VenomAccent() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const ink = ref.current, link = ink?.closest('a');
    if (!ink || !link) return;
    const allowed = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
    let frame = 0, mouseX = 0, mouseY = 0;
    const draw = () => {
      frame = 0;
      const rect = link.getBoundingClientRect(), r = rect.height / 2;
      if (r === 0) return;
      const x = mouseX - rect.left, y = mouseY - rect.top;
      const cap = Math.max(r, Math.min(rect.width - r, x));
      const dx = x - cap, dy = y - r, d = Math.hypot(dx, dy);
      if (d < r * .28) { delete ink.dataset.pulling; return; }
      ink.style.setProperty('--tip-x', (cap + (r - 2) * dx / d) + 'px');
      ink.style.setProperty('--tip-y', (r + (r - 2) * dy / d) + 'px');
      ink.style.setProperty('--tip-angle', Math.atan2(dy, dx) + 'rad');
      ink.style.setProperty('--reach', String(Math.min(.8, d / r * .8)));
      ink.dataset.pulling = 'true';
    };
    const move = (event: PointerEvent) => {
      if (!allowed.matches || event.pointerType === 'touch') return;
      mouseX = event.clientX; mouseY = event.clientY;
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const reset = () => { cancelAnimationFrame(frame); frame = 0; delete ink.dataset.pulling; };
    link.addEventListener('pointermove', move, { passive: true });
    link.addEventListener('pointerleave', reset);
    allowed.addEventListener('change', reset);
    return () => { reset(); link.removeEventListener('pointermove', move); link.removeEventListener('pointerleave', reset); allowed.removeEventListener('change', reset); };
  }, []);
  return <span aria-hidden="true" className="landing-venom-ink" ref={ref}>
    <svg viewBox="0 0 22 20" fill="currentColor"><path d="M0 0C4 1 5 7 9 7.9 13.4 8.8 16.6 5.8 19 7.7c3 2.5.9 6.7-2.5 6.1-3.4-.6-4.6-3.4-8.5-2.1C5 12.8 4 16.5 0 20Z"/></svg>
  </span>;
}
