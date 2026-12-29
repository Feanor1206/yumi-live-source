'use client';

import { useEffect, useRef, type PointerEvent } from 'react';
import { ArrowRightIcon } from '@/components/ui/icons';
import { Link } from '@/i18n/navigation';

const grooves = Array.from({ length: 21 }, (_, i) => {
  const start = 128 + i * 8;
  return `M -22 ${start} C 170 ${start + 47}, 297 ${305 - i * 7}, 430 ${288 - i * 5} S 596 ${20 + i * 3}, 764 ${101 + i * 4} S 914 ${321 - i * 6}, 1055 ${188 - i * 4} S 1150 ${66 - i * 5}, 1239 ${42 + i * 3}`;
});

export function WordScore({
  words, languages, lookup, recall, revealed, onReveal, revealLabel, hideLabel,
}: {
  words: { bi: string; vi: string };
  languages: { bi: string; vi: string };
  lookup: string;
  recall: boolean;
  revealed: boolean;
  onReveal: () => void;
  revealLabel: string;
  hideLabel: string;
}) {
  const light = useRef<HTMLDivElement>(null);
  const motion = useRef<MediaQueryList | null>(null);
  const frame = useRef<number | null>(null);
  const pointer = useRef({ x: 0, y: 0 });

  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
  }, []);

  function follow(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse') return;
    motion.current ??= matchMedia('(prefers-reduced-motion: no-preference) and (hover: hover)');
    if (!motion.current.matches) return;
    pointer.current.x = event.clientX;
    pointer.current.y = event.clientY;
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      const sprite = light.current;
      if (!sprite?.parentElement) return;
      const crop = sprite.parentElement.getBoundingClientRect();
      // Move the cached light in whole dot cells, so the engraved grid stays anchored.
      const dx = Math.round((pointer.current.x - crop.left - crop.width * .73) / 4) * 4;
      const dy = Math.round((pointer.current.y - crop.top - crop.height * .34) / 4) * 4;
      sprite.style.setProperty('--light-offset', 'translate3d(' + dx + 'px, ' + dy + 'px, 0)');
    });
  }

  function reset() {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    light.current?.style.removeProperty('--light-offset');
  }

  return (
    <div className="word-score" onPointerMove={follow} onPointerLeave={reset}>
      <div className="word-score-grain" aria-hidden="true">
        <div className="word-score-light" ref={light} />
      </div>
      <svg className="word-score-lines" viewBox="0 0 1200 440" preserveAspectRatio="xMidYMid slice"
        fill="none" width="1200" height="440" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="score-path-light" x1="0" x2="1" y1="1" y2="0">
            <stop stopColor="#659284" stopOpacity="0" />
            <stop offset=".35" stopColor="#7aaba0" stopOpacity=".32" />
            <stop offset=".64" stopColor="#82b6ab" stopOpacity=".82" />
            <stop offset="1" stopColor="#edaa71" stopOpacity=".22" />
          </linearGradient>
        </defs>
        <g stroke="url(#score-path-light)" strokeWidth=".85">
          {grooves.map((path) => <path d={path} key={path} />)}
        </g>
      </svg>
      <dl className="word-score-pair" key={words.bi}>
        <div className="word-score-line word-score-line-bi" data-compact={words.bi.length > 8}>
          <dt>{languages.bi}</dt>
          <dd lang="bi">{words.bi}</dd>
        </div>
        <div className="word-score-line word-score-line-vi" data-compact={words.vi.length > 8}>
          <dt>{languages.vi}</dt>
          <dd>
            {recall ? (
              <button type="button" className="word-score-reveal" data-revealed={revealed}
                aria-expanded={revealed} aria-label={revealed ? `${hideLabel}: ${words.vi}` : revealLabel}
                onClick={onReveal}>
                {revealed ? <span lang="vi">{words.vi}</span> : <span>{revealLabel} <span aria-hidden="true">↗</span></span>}
              </button>
            ) : <span lang="vi">{words.vi}</span>}
          </dd>
        </div>
      </dl>
      <Link className="word-score-lookup" href={{ pathname: '/dictionary', query: { q: words.bi } }} prefetch={false}>
        {lookup}<ArrowRightIcon aria-hidden="true" />
      </Link>
    </div>
  );
}
