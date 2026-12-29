'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useId } from 'react';
import {
  ArrowRightIcon,
  BookOpenIcon,
  ChatIcon,
  HeadphonesIcon,
  LockIcon,
  TargetIcon,
  VideoIcon,
} from '@/components/ui/icons';
import type { StartSession } from '@/features/learn/hooks';
import { Link } from '@/i18n/navigation';
import styles from './quick-practice.module.css';

type QuickPracticeProps = {
  learned?: number;
  dueNow?: number;
  pendingKind?: StartSession['kind'];
  error: boolean;
  noPracticeItems?: boolean;
  onPractice: () => void;
};

function ReviewCards() {
  return (
    <svg viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="1.9"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 22 2.7 9a2.5 2.5 0 0 1 2-3L23 2.8a2.5 2.5 0 0 1 3 2l.5 2.5" />
      <rect x="7.5" y="10.5" width="25.5" height="20.5" rx="3.5" />
      <path d="M24.7 19a5 5 0 1 0-.6 5.1M25 15.5v4h-4" />
    </svg>
  );
}

function GamesIcon() {
  return (
    <svg viewBox="0 0 28 24" fill="none" stroke="currentColor" strokeWidth="1.9"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 4.5h12c3 0 4 3 5.4 11.1.7 4.2-2.8 5.7-5.2 3.2l-2.5-2.9h-7.4l-2.5 2.9c-2.4 2.5-5.9 1-5.2-3.2C4 7.5 5 4.5 8 4.5Z" />
      <path d="M6.9 10.4h4.6M9.2 8.1v4.6M17.3 11.5h.1m2.5-2.9h.1" />
    </svg>
  );
}

export function QuickPractice({
  learned, dueNow, pendingKind, error, noPracticeItems = false, onPractice,
}: QuickPracticeProps) {
  const t = useTranslations('learn');
  const common = useTranslations('common');
  const play = useTranslations('play');
  const vi = useLocale() === 'vi';
  const hintId = useId();
  const dueId = useId();
  const canPractice = learned !== undefined && learned > 0;
  const loading = learned === undefined && !error && !noPracticeItems;
  const starting = pendingKind === 'practice';

  const status = dueNow === undefined
    ? undefined
    : dueNow === 0
      ? (vi ? 'Chưa có từ đến hạn' : 'Nothing due yet')
      : (vi ? `${dueNow} từ đến hạn` : `${dueNow} ${dueNow === 1 ? 'word' : 'words'} due`);
  const hint = noPracticeItems
    ? (vi ? 'Chưa có bộ từ phù hợp để luyện lúc này.' : 'No matching words to practise right now.')
    : learned === 0
      ? (vi ? 'Chưa có từ đã học. Học một từ để mở.' : 'No studied words yet. Learn a word to unlock.')
      : loading ? common('loading') : undefined;

  return (
    <section className={`yumi-practice-section ${styles.desk}`} aria-labelledby="quick-practice-heading">
      <h2 id="quick-practice-heading" className="yumi-section-title">{t('quickPractice')}</h2>
      <div className={`yumi-card ${styles.sheet}`} data-quick-practice="">
        <Link href="/review" prefetch={false} className={styles.review}
          aria-label={common('review')} aria-describedby={status ? dueId : undefined}>
          <ReviewCards />
          <span className={styles.reviewCopy}>
            <strong>{common('review')}</strong>
            {status && <span id={dueId}>{status}</span>}
          </span>
          <ArrowRightIcon />
        </Link>
        <button type="button" className={styles.weak} onClick={onPractice}
          disabled={!canPractice || pendingKind !== undefined}
          aria-label={t('practiceTile')} aria-describedby={hint ? hintId : undefined}
          aria-busy={loading || starting}>
          {learned === 0 ? <LockIcon /> : <TargetIcon />}
          <span className={styles.weakCopy}>
            <strong>{starting ? common('loading') : t('practiceTile')}</strong>
            {hint && <span id={hintId} role={noPracticeItems ? 'status' : undefined}>{hint}</span>}
          </span>
          {canPractice && !pendingKind && <ArrowRightIcon />}
        </button>
        {error && !noPracticeItems && <p role="alert" className={styles.error}>{common('error')}</p>}
        <div className={styles.tools}>
          <Link href="/play" prefetch={false} className={styles.games}><GamesIcon />{common('play')}</Link>
          <Link href="/play/call" prefetch={false}><ChatIcon />{play('callNav')}</Link>
          <Link href="/play/shadowing" prefetch={false}><HeadphonesIcon />{play('shadowingNav')}</Link>
          <Link href="/grammar" prefetch={false}><BookOpenIcon />{common('grammar')}</Link>
          <Link href="/videos" prefetch={false}><VideoIcon />{common('videos')}</Link>
        </div>
      </div>
    </section>
  );
}
