'use client';

import { useEffect, useRef } from 'react';
import type { AppLocale } from '@/i18n/routing';
import './tanna-coast.css';
import './tanna-cels.css';

// The mask and reflection coordinates use the original 1344 × 756 image.
const TILE_H = 128;
const CYCLE_SECONDS = 6.4;

const WATER_GLINTS: Array<{ x: number; y: number; r: number; d: string; delay: string }> = [
  { x: 404, y: 586, r: 1.5, d: '4.1s', delay: '0s' },
  { x: 432, y: 598, r: 1.7, d: '4.8s', delay: '-1.3s' },
  { x: 386, y: 612, r: 1.8, d: '4.4s', delay: '-2.2s' },
  { x: 422, y: 626, r: 2.0, d: '5.1s', delay: '-0.8s' },
  { x: 448, y: 642, r: 1.6, d: '3.9s', delay: '-2.8s' },
  { x: 408, y: 660, r: 2.1, d: '4.6s', delay: '-1.7s' },
  { x: 438, y: 680, r: 1.9, d: '4.3s', delay: '-0.5s' },
  { x: 420, y: 704, r: 2.0, d: '5.0s', delay: '-3.0s' },
  { x: 452, y: 722, r: 1.6, d: '4.2s', delay: '-1.1s' },
];

const STARS: Array<{ x: number; y: number; r: number; d: string; delay: string }> = [
  { x: 228, y: 68, r: 1.35, d: '5.8s', delay: '0s' },
  { x: 388, y: 112, r: 1.15, d: '6.9s', delay: '-2.1s' },
  { x: 526, y: 54, r: 1.25, d: '7.4s', delay: '-4.0s' },
  { x: 1106, y: 82, r: 1.45, d: '6.2s', delay: '-1.4s' },
  { x: 842, y: 44, r: 1.1, d: '7.8s', delay: '-3.3s' },
];

export function TannaCoast({ locale }: { locale: AppLocale }) {
  const plateRef = useRef<HTMLDivElement>(null);
  const offsetRef = useRef<SVGFEOffsetElement>(null);
  const switchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const plate = plateRef.current;
    const offset = offsetRef.current;
    const toggle = switchRef.current;
    if (!plate || !offset || !toggle) return;

    const mq = window.matchMedia('(prefers-reduced-motion: no-preference) and (forced-colors: none)');
    let visible = typeof IntersectionObserver === 'undefined';
    let raf = 0;
    let elapsed = 0;
    let last = 0;
    let painted = -100;

    const tick = (now: number) => {
      if (last) elapsed += Math.min(60, now - last) / 1000;
      last = now;
      if (now - painted >= 32) {
        const dy = ((elapsed / CYCLE_SECONDS) % 1) * TILE_H;
        const dx = Math.sin(elapsed * 0.5) * 4.5;
        offset.setAttribute('dy', dy.toFixed(2));
        offset.setAttribute('dx', dx.toFixed(2));
        painted = now;
      }
      raf = window.requestAnimationFrame(tick);
    };

    const sync = () => {
      window.cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
      if (!mq.matches || !toggle.checked || !visible || document.hidden) return;
      raf = window.requestAnimationFrame(tick);
    };

    const observer =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(
            ([entry]) => {
              visible = entry.isIntersecting;
              sync();
            },
            { rootMargin: '20px', threshold: 0 },
          );

    observer?.observe(plate);
    toggle.addEventListener('change', sync);
    mq.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    sync();

    return () => {
      window.cancelAnimationFrame(raf);
      observer?.disconnect();
      toggle.removeEventListener('change', sync);
      mq.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  return (
    <div ref={plateRef} className="tanna-plate" data-tanna-plate="">
      <input
        ref={switchRef}
        type="checkbox"
        role="switch"
        defaultChecked
        className="tanna-motion-switch"
        aria-label={locale === 'vi' ? 'Chuyển động mặt nước' : 'Water movement'}
      />
      <span className="tanna-motion-mark" aria-hidden="true">
        <svg width="17" height="17" viewBox="0 0 20 20" fill="currentColor" focusable="false">
          <path d="M5 3h3.5v14H5zm6.5 0H15v14h-3.5z" />
          <path d="M5 3 17 10 5 17z" />
        </svg>
      </span>
      <div className="tanna-picture" aria-hidden="true">
        <svg
          className="tanna-art"
          width="1344"
          height="756"
          viewBox="0 0 1344 756"
          preserveAspectRatio="xMidYMax slice"
          focusable="false"
        >
          <defs>
            <filter
              id="shinkai-water-flow"
              x="0"
              y="440"
              width="1344"
              height="316"
              filterUnits="userSpaceOnUse"
              colorInterpolationFilters="sRGB"
            >
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.005 0.036"
                numOctaves="2"
                seed="19"
                stitchTiles="stitch"
                x="0"
                y="440"
                width="1344"
                height={TILE_H}
                result="waveTile"
              />
              <feTile in="waveTile" x="0" y="440" width="1344" height="316" result="tiled" />
              <feOffset ref={offsetRef} in="tiled" dx="0" dy="0" result="scrolled" />
              <feDisplacementMap
                in="SourceGraphic"
                in2="scrolled"
                scale="10"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>

            <linearGradient id="shinkai-horizon-fade" x1="0" y1="570" x2="0" y2="594" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#000" />
              <stop offset="100%" stopColor="#fff" />
            </linearGradient>

            {/* Keep the grass, pole and shoreline outside the water mask. */}
            <linearGradient id="shinkai-grass-fade" x1="860" y1="0" x2="1120" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#000" stopOpacity="0" />
              <stop offset="60%" stopColor="#000" stopOpacity=".65" />
              <stop offset="100%" stopColor="#000" stopOpacity="1" />
            </linearGradient>

            <linearGradient id="shinkai-sand-fade" x1="620" y1="680" x2="720" y2="752" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#000" stopOpacity="0" />
              <stop offset="55%" stopColor="#000" stopOpacity=".62" />
              <stop offset="100%" stopColor="#000" stopOpacity="1" />
            </linearGradient>

            <mask id="shinkai-ocean-mask" maskUnits="userSpaceOnUse" x="0" y="570" width="1344" height="186">
              <rect x="0" y="570" width="1344" height="186" fill="#fff" />
              <rect x="0" y="570" width="1344" height="26" fill="url(#shinkai-horizon-fade)" />
              <rect x="860" y="570" width="484" height="186" fill="url(#shinkai-grass-fade)" />
              <rect x="0" y="570" width="1344" height="186" fill="url(#shinkai-sand-fade)" />
            </mask>

            <radialGradient id="shinkai-twilight-glint" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fff4ea" stopOpacity=".95" />
              <stop offset="45%" stopColor="#f5be9f" stopOpacity=".55" />
              <stop offset="100%" stopColor="#f5be9f" stopOpacity="0" />
            </radialGradient>
          </defs>

          <image href="/images/tanna-coast-shinkai.webp" width="1344" height="756" />

          <g className="tanna-live-layers">
            <g className="shinkai-stars">
              {STARS.map((s, i) => (
                <circle
                  key={i}
                  className="shinkai-star"
                  cx={s.x}
                  cy={s.y}
                  r={s.r}
                  fill="#fff7ee"
                  style={{ animationDuration: s.d, animationDelay: s.delay }}
                />
              ))}
            </g>

            {/* Use one opaque layer so the original waves don’t show through. */}
            <g mask="url(#shinkai-ocean-mask)">
              <image
                className="tanna-water-surface"
                href="/images/tanna-coast-shinkai.webp"
                width="1344"
                height="756"
                filter="url(#shinkai-water-flow)"
              />
            </g>

            <g className="shinkai-glints">
              {WATER_GLINTS.map((g, i) => (
                <g key={i} transform={`translate(${g.x} ${g.y})`}>
                  <ellipse
                    className="shinkai-glint"
                    rx={g.r * 3.4}
                    ry={g.r}
                    fill="url(#shinkai-twilight-glint)"
                    style={{ animationDuration: g.d, animationDelay: g.delay }}
                  />
                </g>
              ))}
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
}
