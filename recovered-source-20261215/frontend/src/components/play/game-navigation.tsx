'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';

const NAV_ITEMS = [
  { href: '/play', key: 'memoryNav' },
  { href: '/play/recall', key: 'recallNav' },
  { href: '/play/cloze', key: 'clozeNav' },
  { href: '/play/dictation', key: 'dictationNav' },
  { href: '/play/builder', key: 'builderNav' },
  { href: '/play/tones', key: 'tonesNav' },
  { href: '/play/phrasebook', key: 'phrasebookNav' },
  { href: '/play/compounds', key: 'compoundNav' },
  { href: '/play/shadowing', key: 'shadowingNav' },
  { href: '/play/call', key: 'callNav' },
] as const;

export function GameNavigation() {
  const path = usePathname();
  const t = useTranslations('play');
  const common = useTranslations('common');
  const navRef = useRef<HTMLElement>(null);
  const [overflowLeft, setOverflowLeft] = useState(false);
  const [overflowRight, setOverflowRight] = useState(false);

  const syncOverflow = useCallback(() => {
    const el = navRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 2) {
      setOverflowLeft(false);
      setOverflowRight(false);
      return;
    }
    setOverflowLeft(el.scrollLeft > 2);
    setOverflowRight(el.scrollLeft < maxScroll - 2);
  }, []);

  useEffect(() => {
    const active = navRef.current?.querySelector<HTMLAnchorElement>('a[aria-current="page"]');
    if (active && typeof active.scrollIntoView === 'function') {
      active.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
    syncOverflow();
  }, [path, syncOverflow]);

  useEffect(() => {
    const el = navRef.current;
    if (!el) return;
    syncOverflow();
    const onScroll = () => syncOverflow();
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', syncOverflow);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(syncOverflow);
      observer.observe(el);
    }

    return () => {
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', syncOverflow);
      observer?.disconnect();
    };
  }, [syncOverflow]);

  return (
    <div
      className="game-nav-wrap"
      data-overflow-left={overflowLeft ? 'true' : undefined}
      data-overflow-right={overflowRight ? 'true' : undefined}
    >
      <nav ref={navRef} className="game-navigation" aria-label={common('play')}>
        {NAV_ITEMS.map(({ href, key }) => (
          <Link
            key={href}
            href={href}
            prefetch={false}
            aria-current={path === href ? 'page' : undefined}
          >
            {t(key)}
          </Link>
        ))}
      </nav>
    </div>
  );
}
