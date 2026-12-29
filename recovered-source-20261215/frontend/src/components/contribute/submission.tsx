'use client';

import { useTranslations } from 'next-intl';
import type { Contribution } from '@/features/contribute/hooks';

export function Submission({ item }: { item: Contribution }) {
  const t = useTranslations('contribution');
  const media = useTranslations('player');
  return <div className="stack">
    <p className="muted" lang={item.prompt.lang}>{item.prompt.text}</p>
    {item.text && <strong lang={item.lang}>{item.text}</strong>}
    {item.audio_url && <audio controls preload="none" src={item.audio_url} aria-label={media('listen')} />}
    <div><span className="chip">{t(item.status)}</span></div>
  </div>;
}
