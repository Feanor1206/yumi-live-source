'use client';

import { useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import {
  isSoundEffectsEnabled,
  playChime,
  setSoundEffectsEnabled,
  subscribeSoundEffects,
} from '@/features/audio/tactile-chimes';
import {
  ChevronDownIcon,
  CompassIcon,
  HomeIcon,
  KeyboardIcon,
  LogOutIcon,
  SearchIcon,
  UserIcon,
  VolumeIcon,
  VolumeOffIcon,
} from '@/components/ui/icons';
import { LocaleSwitch } from '@/components/ui/locale-switch';
import { useDisclosure } from '@/components/ui/use-disclosure';
import { YumiChatLink } from '@/components/yumi/yumi-chat-link';

export type NavigationItem = { href: string; label: string; Icon: typeof HomeIcon; mobile?: true; chatTrigger?: true };

const getServerSoundSnapshot = () => true;

function isActivePath(current: string, href: string) {
  if (href === '/learn') {
    return current === '/learn' || current.startsWith('/learn/') || current.startsWith('/lesson/') || current.startsWith('/session/');
  }
  return current === href || current.startsWith(`${href}/`);
}

export function NavigationLink({ item, path, className, onClick }: {
  item: NavigationItem;
  path: string;
  className: string;
  onClick?: () => void;
}) {
  const { href, label, Icon, chatTrigger } = item;
  const active = isActivePath(path, href);
  const linkClassName = active ? `${className} yumi-nav-active` : className;
  const ariaCurrent = active ? 'page' : undefined;

  if (chatTrigger) {
    return (
      <YumiChatLink href={href} className={linkClassName} aria-current={ariaCurrent} onClick={onClick}>
        <Icon className="yumi-nav-icon" />
        <span>{label}</span>
      </YumiChatLink>
    );
  }

  return (
    <Link href={href} prefetch={false} className={linkClassName}
      aria-current={ariaCurrent} onClick={onClick}
    >
      <Icon className="yumi-nav-icon" />
      <span>{label}</span>
    </Link>
  );
}

export function MobileNavMenu({ items, path }: { items: NavigationItem[]; path: string }) {
  const t = useTranslations('common');
  const { open, setOpen, menuRef, trigger, menuId } = useDisclosure();
  const hasActiveRoute = items.some(({ href }) => isActivePath(path, href));
  const triggerClass = hasActiveRoute
    ? 'yumi-nav-link yumi-nav-active'
    : open
      ? 'yumi-nav-link yumi-nav-open'
      : 'yumi-nav-link';

  return (
    <div className="yumi-mobile-menu" ref={menuRef}>
      <button type="button" className={triggerClass}
        ref={trigger} aria-expanded={open} aria-controls={open ? menuId : undefined}
        onClick={() => setOpen(!open)}
      >
        <ChevronDownIcon className="yumi-nav-icon yumi-mobile-chevron" />
        <span>{t('moreNavigation')}</span>
      </button>
      {open && <div id={menuId} className="yumi-dropdown">
        {items.map((item) => <NavigationLink key={item.href} item={item} path={path}
          className="yumi-dropdown-item" onClick={() => setOpen(false)} />)}
      </div>}
    </div>
  );
}

export function UtilityBar({
  displayName,
  email,
  xp,
  path,
  locale,
  logoutPending,
  onLogout,
  onOpenShortcuts,
}: {
  displayName: string;
  email?: string;
  xp?: number;
  path: string;
  locale: string;
  logoutPending: boolean;
  onLogout: () => void;
  onOpenShortcuts?: () => void;
}) {
  const t = useTranslations('common');
  const learn = useTranslations('learn');
  const { open: menuOpen, setOpen: setMenuOpen, menuRef, trigger, menuId } = useDisclosure();
  const soundEnabled = useSyncExternalStore(
    subscribeSoundEffects,
    isSoundEffectsEnabled,
    getServerSoundSnapshot,
  );
  const initial = Array.from(displayName.trim())[0]?.toLocaleUpperCase(locale) ?? '?';

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEffectsEnabled(next);
    if (next) playChime('tileTap');
  };

  return (
    <div className="yumi-utilities">
      <Link href="/dictionary" prefetch={false} className="yumi-icon-btn" aria-label={t('searchDictionary')}>
        <SearchIcon className="yumi-icon-18" />
      </Link>
      <LocaleSwitch className="yumi-locale-pill" />
      <div className="yumi-user-menu-wrap" ref={menuRef}>
        <button
          type="button"
          className="yumi-user-pill"
          ref={trigger}
          aria-expanded={menuOpen}
          aria-controls={menuOpen ? menuId : undefined}
          aria-label={t('accountMenu')}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span className="yumi-avatar" aria-hidden="true">{initial}</span>
          <span className="yumi-user-meta">
            <span className="yumi-user-name">{displayName}</span>
            {xp !== undefined && <span className="yumi-user-level mono-value">{xp} XP</span>}
          </span>
          <ChevronDownIcon className="yumi-chevron" />
        </button>
        {menuOpen && (
          <div id={menuId} className="yumi-dropdown">
            <div className="yumi-dropdown-header">
              <span className="yumi-avatar yumi-dropdown-avatar" aria-hidden="true">{initial}</span>
              <div className="yumi-dropdown-identity">
                <div className="yumi-dropdown-name-row">
                  <span className="yumi-dropdown-name">{displayName}</span>
                  {xp !== undefined && <span className="yumi-dropdown-xp mono-value">{xp} XP</span>}
                </div>
                {email && <span className="yumi-dropdown-email" title={email}>{email}</span>}
              </div>
            </div>
            <Link
              href="/profile"
              prefetch={false}
              className="yumi-dropdown-item"
              aria-current={isActivePath(path, '/profile') ? 'page' : undefined}
              onClick={() => setMenuOpen(false)}
            >
              <UserIcon className="yumi-dropdown-icon" />
              <span>{t('profile')}</span>
            </Link>
            <Link
              href="/onboarding"
              prefetch={false}
              className="yumi-dropdown-item"
              aria-current={isActivePath(path, '/onboarding') ? 'page' : undefined}
              onClick={() => setMenuOpen(false)}
            >
              <CompassIcon className="yumi-dropdown-icon" />
              <span>{learn('changeCourse')}</span>
            </Link>
            {onOpenShortcuts && (
              <button
                type="button"
                className="yumi-dropdown-item"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenShortcuts();
                }}
              >
                <KeyboardIcon className="yumi-dropdown-icon" />
                <span>{t('shortcuts')}</span>
                <kbd className="yumi-dropdown-kbd" aria-hidden="true">?</kbd>
              </button>
            )}
            <button
              type="button"
              className="yumi-dropdown-item"
              aria-pressed={soundEnabled}
              onClick={handleToggleSound}
            >
              {soundEnabled
                ? <VolumeIcon className="yumi-dropdown-icon" />
                : <VolumeOffIcon className="yumi-dropdown-icon" />}
              <span>{soundEnabled ? t('soundOn') : t('soundOff')}</span>
            </button>
            <div className="yumi-dropdown-divider" role="separator" />
            <button
              type="button"
              className="yumi-dropdown-item yumi-dropdown-danger"
              disabled={logoutPending}
              onClick={() => {
                setMenuOpen(false);
                onLogout();
              }}
            >
              <LogOutIcon className="yumi-dropdown-icon" />
              <span>{t('logout')}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
