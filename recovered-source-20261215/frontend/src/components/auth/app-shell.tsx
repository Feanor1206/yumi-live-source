'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useQueryClient } from '@tanstack/react-query';
import { currentUserKey, unauthenticatedEvent, useCurrentUser, useLogout } from '@/features/auth/hooks';
import { useProgressSummary } from '@/features/learn/hooks';
import { useGlobalShortcuts } from '@/features/shortcuts/use-shortcuts';
import { openYumiChat } from '@/features/yumi/pet-events';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { SiteHeader } from '@/components/site-header';
import { LoadError, Loading } from '@/components/status';
import { BrandMark } from '@/components/ui/brand-mark';
import {
  BookmarkIcon,
  BookOpenIcon,
  ChatIcon,
  CompassIcon,
  FeatherIcon,
  HibiscusIcon,
  HomeIcon,
  ShieldIcon,
  SparklesIcon,
  TargetIcon,
  UserIcon,
  VideoIcon,
} from '@/components/ui/icons';
import { MobileNavMenu, NavigationLink, UtilityBar, type NavigationItem } from './utility-bar';

const KeyboardShortcutsModal = dynamic(
  () => import('@/components/ui/keyboard-shortcuts-modal').then((mod) => mod.KeyboardShortcutsModal),
  { ssr: false },
);

const SIGNED_IN_HINT_KEY = 'yumi.wasSignedIn';
const SIGNED_IN_HINT_EVENT = 'yumi:signed-in-hint-change';
const getServerSignedInHint = () => false;

function readSignedInHint(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(SIGNED_IN_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function writeSignedInHint(signedIn: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (signedIn) {
      window.sessionStorage.setItem(SIGNED_IN_HINT_KEY, '1');
    } else {
      window.sessionStorage.removeItem(SIGNED_IN_HINT_KEY);
    }
  } catch {
    /* sessionStorage may be unavailable */
  }
  window.dispatchEvent(new Event(SIGNED_IN_HINT_EVENT));
}

function subscribeSignedInHint(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(SIGNED_IN_HINT_EVENT, listener);
  return () => window.removeEventListener(SIGNED_IN_HINT_EVENT, listener);
}

export function AppShell({ children, allowGuests = false }: { children: ReactNode; allowGuests?: boolean }) {
  const profile = useCurrentUser();
  const summary = useProgressSummary(!!profile.data);
  const logout = useLogout();
  const cache = useQueryClient();
  const router = useRouter();
  const path = usePathname();
  const locale = useLocale();
  const t = useTranslations('common');
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const wasSignedIn = useSyncExternalStore(
    subscribeSignedInHint,
    readSignedInHint,
    getServerSignedInHint,
  );

  const toggleShortcuts = useCallback(() => setShortcutsOpen((open) => !open), []);
  const openShortcuts = useCallback(() => setShortcutsOpen(true), []);
  const closeShortcuts = useCallback(() => setShortcutsOpen(false), []);
  const handleOpenYumiShortcut = useCallback(() => {
    setShortcutsOpen(false);
    openYumiChat();
  }, []);

  useGlobalShortcuts({
    onToggleHelp: toggleShortcuts,
    onOpenYumi: handleOpenYumiShortcut,
  });

  useEffect(() => {
    if (profile.data) {
      writeSignedInHint(true);
    } else if (!profile.isPending && profile.data === null) {
      writeSignedInHint(false);
    }
  }, [profile.data, profile.isPending]);

  useEffect(() => {
    const signout = () => {
      if (allowGuests && !cache.getQueryData(currentUserKey)) return;
      writeSignedInHint(false);
      cache.clear();
      cache.setQueryData(currentUserKey, null);
      if (!allowGuests) router.replace('/login');
    };
    window.addEventListener(unauthenticatedEvent, signout);
    return () => window.removeEventListener(unauthenticatedEvent, signout);
  }, [allowGuests, cache, router]);

  useEffect(() => {
    if (!allowGuests && profile.data === null) router.replace('/login');
  }, [allowGuests, profile.data, router]);

  useEffect(() => {
    if (!window.location.hash) window.scrollTo(0, 0);
  }, [path]);

  const links: NavigationItem[] = [
    { href: '/learn', label: t('learning'), Icon: HomeIcon, mobile: true },
    { href: '/words', label: t('words'), Icon: BookmarkIcon },
    { href: '/grammar', label: t('grammar'), Icon: SparklesIcon },
    { href: '/videos', label: t('videos'), Icon: VideoIcon },
    { href: '/play', label: t('play'), Icon: HibiscusIcon },
    { href: '/review', label: t('review'), Icon: TargetIcon, mobile: true },
    { href: '/contribute', label: t('contribute'), Icon: FeatherIcon },
    { href: '/dictionary', label: t('dictionary'), Icon: BookOpenIcon, mobile: true },
    { href: '/assistant', label: t('assistant'), Icon: ChatIcon, chatTrigger: true },
    { href: '/leaderboard', label: t('leaderboard'), Icon: CompassIcon },
    { href: '/profile', label: t('profile'), Icon: UserIcon },
  ];
  if (profile.data?.roles.some((role) => role !== 'learner')) {
    links.push({ href: '/admin/content', label: t('admin'), Icon: ShieldIcon });
  }

  const isLearnHome = path === '/learn';
  const showLearningNavigation = !allowGuests || !!profile.data || (profile.isPending && wasSignedIn);

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSuccess: () => {
        writeSignedInHint(false);
        router.replace('/login');
      },
    });
  };

  return (
    <div className={showLearningNavigation ? 'yumi-shell' : undefined}>
      {showLearningNavigation && <a href="#main-content" className="skip-link">{t('skipToContent')}</a>}
      {showLearningNavigation && <aside className="yumi-sidebar" aria-label={t('brand')}>
        <div className="yumi-sidebar-top">
          <Link href="/learn" className="yumi-brand" prefetch={false}>
            <BrandMark subtitle={t('brandSubtitle')} />
          </Link>
          <div className="yumi-mobile-utilities">
            {profile.data && (
              <UtilityBar
                displayName={profile.data.display_name}
                email={profile.data.email}
                xp={summary.data?.xp_total}
                path={path}
                locale={locale}
                logoutPending={logout.isPending}
                onLogout={handleLogout}
                onOpenShortcuts={openShortcuts}
              />
            )}
          </div>
        </div>

        {profile.data && (
          <nav className="yumi-nav" aria-label={t('learning')}>
            {links.map((item) => <NavigationLink key={item.href} item={item} path={path}
              className={item.mobile ? 'yumi-nav-link' : 'yumi-nav-link yumi-nav-desktop-link'} />)}
            <MobileNavMenu key={path} items={links.filter((item) => !item.mobile)} path={path} />
          </nav>
        )}

        <div className="yumi-sidebar-divider" aria-hidden="true" />

        <div className="yumi-sidebar-art" aria-hidden="true">
          <Image
            src="/images/sidebar-tropical.jpg"
            alt=""
            fill
            sizes="200px"
            unoptimized
            className="yumi-sidebar-art-img"
          />
        </div>
      </aside>}

      <div className={showLearningNavigation ? 'yumi-stage' : undefined}>
        {showLearningNavigation ? <header className={isLearnHome ? 'yumi-topbar yumi-topbar-overlay' : 'yumi-topbar'}>
          {profile.data && (
            <UtilityBar
              displayName={profile.data.display_name}
              email={profile.data.email}
              xp={summary.data?.xp_total}
              path={path}
              locale={locale}
              logoutPending={logout.isPending}
              onLogout={handleLogout}
              onOpenShortcuts={openShortcuts}
            />
          )}
        </header> : <SiteHeader actions={profile.isPending ? false : undefined} />}

        <main id="main-content" tabIndex={-1} className={showLearningNavigation ? (isLearnHome ? 'yumi-stage-home' : 'yumi-stage-inner') : 'main-area yumi-guest-main'}>
          {logout.isError && <div className="yumi-stage-notice"><LoadError error={logout.error} /></div>}
          {allowGuests ? children : profile.isError
            ? <div className="yumi-stage-notice"><LoadError error={profile.error} retry={() => void profile.refetch()} /></div>
            : profile.data ? children : <div className="yumi-stage-notice"><Loading variant={isLearnHome ? 'dashboard' : 'default'} /></div>}
        </main>
      </div>

      {shortcutsOpen && <KeyboardShortcutsModal onClose={closeShortcuts} />}
    </div>
  );
}
