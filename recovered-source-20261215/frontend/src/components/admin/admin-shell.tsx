'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { useCurrentUser, type User } from '@/features/auth/hooks';
import { Link, usePathname } from '@/i18n/navigation';
import { ShieldIcon } from '@/components/ui/icons';
import { YumiProp } from '@/components/yumi/art';

function isContentEditor(user: User | null | undefined) {
  return !!user?.roles.some((role) => role === 'admin' || role === 'native_speaker' || role === 'reviewer');
}

export function AdminShell({ children }: { children: ReactNode }) {
  const user = useCurrentUser().data;
  const path = usePathname();
  const t = useTranslations('admin');
  const admin = !!user?.roles.includes('admin');
  const reviewer = admin || !!user?.roles.includes('reviewer');
  const content = isContentEditor(user);
  const links = [
    { title: t('vocabulary'), href: '/admin/content', allowed: content },
    { title: t('courses'), href: '/admin/content/courses', allowed: content },
    { title: t('orthography'), href: '/admin/content/orthography', allowed: admin },
    { title: t('review'), href: '/admin/review', allowed: reviewer },
    { title: t('importTitle'), href: '/admin/import', allowed: admin },
    { title: t('users'), href: '/admin/users', allowed: admin },
    { title: t('dataset'), href: '/admin/exports', allowed: admin },
  ].filter((item) => item.allowed);
  const adminPage = /^\/admin\/(import|users|exports)(\/|$)/.test(path) || path === '/admin/content/orthography';
  const protectedPage = adminPage ? admin
    : /^\/admin\/review(\/|$)/.test(path) ? reviewer : content;

  if (!protectedPage) return <p className="alert" role="alert">{t('forbidden')}</p>;
  return <section className="stack-large">
    <nav className="yumi-admin-nav" aria-label={t('title')}>
      <div className="between">
        <span className="yumi-admin-label"><ShieldIcon />{t('title')}</span>
        <YumiProp prop="notes" className="yumi-admin-mark" key={path} />
      </div>
      <div className="line">
        {links.map((item) => <Link href={item.href} key={item.href} prefetch={false}
          aria-current={path === item.href ? 'page' : undefined}>{item.title}</Link>)}
      </div>
    </nav>
    {children}
  </section>;
}
