'use client';

import { useEffect, useRef, useState } from 'react';
import type { AppLocale } from '@/i18n/routing';
import './ocean-film.css';

const BASE = '/media/coast';

export function OceanFilm({ locale }: { locale: AppLocale }) {
  const surface = useRef<HTMLDivElement>(null);
  const film = useRef<HTMLVideoElement>(null);
  const requested = useRef(true);
  const [running, setRunning] = useState(true);

  useEffect(() => {
    const video = film.current, region = surface.current;
    if (!video || !region) return;

    const preference = window.matchMedia('(prefers-reduced-motion: no-preference) and (forced-colors: none)');
    let visible = typeof IntersectionObserver === 'undefined', active = true;
    let revision = 0;

    const sync = () => {
      const current = ++revision;
      if (!preference.matches) {
        video.pause();
        if (video.hasAttribute('src')) { video.removeAttribute('src'); video.load(); }
        return;
      }
      if (!visible || document.hidden || !requested.current) { video.pause(); return; }
      if (!video.hasAttribute('src')) {
        video.src = BASE + (window.matchMedia('(max-width: 720px)').matches ? '/coast-mobile.mp4' : '/coast-desktop.mp4');
      }
      void video.play().catch(() => {
        if (!active || revision !== current || !preference.matches || !visible || document.hidden) return;
        requested.current = false;
        setRunning(false);
      });
    };
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting; sync();
    }, { threshold: 0.01 });
    observer?.observe(region);
    document.addEventListener('visibilitychange', sync);
    preference.addEventListener('change', sync);
    region.addEventListener('yumi-coast-toggle', sync);
    region.dataset.filmReady = "";
    sync();
    return () => {
      active = false; delete region.dataset.filmReady; observer?.disconnect();
      document.removeEventListener('visibilitychange', sync);
      preference.removeEventListener('change', sync);
      region.removeEventListener('yumi-coast-toggle', sync);
      video.pause();
    };
  }, []);

  const toggle = () => {
    requested.current = !requested.current;
    setRunning(requested.current);
    surface.current?.dispatchEvent(new Event('yumi-coast-toggle'));
  };

  return (
    <div className="ocean-film" data-ocean-film="" ref={surface}>
      <video ref={film} className="ocean-film-media" data-ocean-video="" aria-hidden="true"
        poster={BASE + '/coast-poster.webp'} preload="none" muted playsInline loop
        width={960} height={300} disablePictureInPicture disableRemotePlayback />

        <button type="button" className="ocean-film-control" data-ocean-pause=""
          aria-label={locale === 'vi' ? 'Chuyển động của sóng biển' : 'Ocean wave motion'}
          aria-pressed={running} onClick={toggle}>
          <svg viewBox="0 0 20 20" width="18" height="18" fill="currentColor" aria-hidden="true">
            {running ? <path d="M5 3h3.5v14H5zm6.5 0H15v14h-3.5z" /> : <path d="M5 3 17 10 5 17z" />}
          </svg>
        </button>

    </div>
  );
}
