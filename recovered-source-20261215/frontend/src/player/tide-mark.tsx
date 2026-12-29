'use client';

import type { AnswerResult } from './store';
import ink from './tide-mark.module.css';

/** Screen readers get the result from the accompanying label. */
export function TideMark({ verdict, paired = false }: { verdict: AnswerResult['verdict']; paired?: boolean }) {
  if (verdict === 'skipped') return null;
  return (
    <span aria-hidden="true" className={ink.mark} data-tide-mark={verdict} data-pair-seal={paired || undefined}>
      <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="16" cy="16" r="14.3" strokeWidth="1.8" />
        <path d="M5.5 22q2.6-1.8 5.2 0t5.3 0 5.2 0 5.3 0M10.8 25.2q2.6 1.8 5.2 0t5.2 0" strokeWidth="1.3" />
        {verdict === 'correct' ? (
          <>
            <circle cx="10" cy="9" r="2.1" fill="#e89432" stroke="none" />
            <path className={ink.check} d="m9 14 4.8 4.3L23 8.5" strokeWidth="3.3" />
          </>
        ) : verdict === 'almost' ? (
          <path className={ink.returning} d="M8 16a8 8 0 0 1 16 0M11 17h10" strokeWidth="2.2" />
        ) : (
          <path className={ink.returning} d="M20 18c6-6 0-10-4.8-8L9 13m2-6-2 6 6 1.7" strokeWidth="2.65" />
        )}
      </svg>
    </span>
  );
}

// The last card can be below the fold. Start the crossing only when it can be seen.
function onLandfall(node: SVGSVGElement | null) {
  if (!node || typeof IntersectionObserver === 'undefined' ||
    !window.matchMedia?.('(prefers-reduced-motion: no-preference) and (forced-colors: none)').matches) return;
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting || entry.intersectionRatio < .5) return;
    node.dataset.underway = '';
    observer.disconnect();
  }, { threshold: .5 });
  observer.observe(node);
  return () => observer.disconnect();
}

/** The last frame is also the still artwork. No motion loop or time dependency. */
export function Landfall() {
  return (
    <svg ref={onLandfall} aria-hidden="true" className={ink.landfall} data-landfall="" viewBox="0 0 292 53" fill="none"
      strokeLinecap="round" strokeLinejoin="round">
      <g className={ink.sun}>
        <circle cx="227" cy="23" r="13" fill="#efa745" />
        <path d="M227 3v3m-10 .1 1.7 2.7m-9 2.8 2.7 1.6m23.2-4.4 1.7-2.7m4.7 7.1 2.7-1.6" stroke="#c66d31" strokeWidth="1.6" />
      </g>
      <path d="M175 37c26-4 27-12 38-10s10 0 15-3l11-6q6-4 11 1l13 10 18 7Z" fill="#598e75" />
      <path d="m217 36 10-4 13-12-4 10 9-6 12 10Z" fill="#a4bf78" />
      <path d="M198 37c25-2 28-6 41-5s14-4 24-2l16 5 9 2Z" fill="#184e44" />
      <path d="M260 31q-1-12 5-17" stroke="#184e44" strokeWidth="2" />
      <path d="M265 14q-3-8-10-5l7 4q-9-2-11 4l12-2q-4 6-1 9l3-8 6 6q1-5-4-8l9 1q-3-5-10-2 3-5 7-6-6-2-8 7" fill="#184e44" />
      <path d="M19 36c19-3 27-1 41-2s35-3 52 0 35-3 55-1 22 4 45 3h63l-25 8-127 2L40 41Z" fill="#92cbbd" />
      <path d="M41 18q5-1 7 3 2-5 8-5m7 8q3-.6 5 2 2-3.5 6-3.5" stroke="#467564" strokeWidth="1.6" />
      <g className={ink.voyage}>
        <g className={ink.canoe}>
          <path d="M149 35V6l7 2-7 2" fill="#bf5237" stroke="#184e44" strokeWidth="1.4" />
          <path d="M151 10q9 7 14 19l-14 2Z" fill="#fff8de" stroke="#184e44" strokeWidth="1.2" />
          <path d="M146 11q-5 7-17 17l17 3Z" fill="#cc573d" />
          <path d="m135 26 11-8m-5 10 5-4" stroke="#ffcc85" strokeWidth="1.6" />
          <path d="M124 32q20 4 47-1l-6 7h-33Z" fill="#123f3c" />
          <path d="M123 37q-7 0-10-2m4 4H98" stroke="#fff8de" strokeWidth="1.5" />
        </g>
      </g>
      <g className={ink.breaker} strokeWidth="2">
        <path d="M7 39q18-3 34 0t35 0 35 0 35 0 35 0 35 0 35 0 29 0" stroke="#087374" />
        <path d="M39 44q10-1.5 20 0t20 0m38 0q10-1.5 20 0t20 0 20 0m21-1q12 2 26 0t28 0" stroke="#498d81" />
        <path d="M90 48h16m25 1h26m27-1h18m24-1h11" stroke="#7cb4a1" strokeWidth="1.5" />
      </g>
      <path d="M74 37h11m81 0h8m52 0h16" stroke="#fff9e6" strokeWidth="1.7" />
    </svg>
  );
}
