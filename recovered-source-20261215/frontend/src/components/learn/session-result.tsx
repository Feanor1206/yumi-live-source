'use client';

import { useEffect, useRef, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { useSessionSummary } from '@/features/learn/session-hooks';
import { useProgressSummary } from '@/features/learn/hooks';
import { emitYumiReaction } from '@/features/yumi/pet-events';
import { useLessonMotion } from '@/player/motion';
import { Landfall } from '@/player/tide-mark';
import { Link } from '@/i18n/navigation';
import { LoadError, Loading } from '@/components/status';
import { Button } from '@/components/ui/button';
import { YumiArtHeader } from '@/components/yumi/art';

export function SessionResult({ sessionId }: { sessionId: string }) {
  const t = useTranslations('player');
  const mistakes = useTranslations('mistakes');
  const format = useFormatter();
  const scoresRef = useLessonMotion('yumi-result');
  const session = useSessionSummary(sessionId);
  const [readProgress, setReadProgress] = useState(false);
  const progress = useProgressSummary(readProgress);
  const celebrated = useRef(false);

  useEffect(() => {
    if (!session.data) return;
    if (!celebrated.current) {
      celebrated.current = true;
      emitYumiReaction('celebrate');
    }
    const timer = setTimeout(() => setReadProgress(true), 1_000);
    return () => clearTimeout(timer);
  }, [session.data]);

  if (session.isError) return <div className="stack"><LoadError error={session.error} retry={() => void session.refetch()} />
    <Link href={`/session/${sessionId}`} className="text-link action-link">{t('title')}</Link></div>;
  if (!session.data) return <Loading />;

  return <section className="player-shell stack-large">
    <YumiArtHeader title={t('completed')} motif="reward" beat={sessionId} detail={t('resultIntro')}>
      <Landfall />
    </YumiArtHeader>
    <dl ref={scoresRef} className="score-grid">
      <div><dt>{t('xp')}</dt><dd><strong>{session.data.xp_preview}</strong></dd></div>
      <div><dt>{t('accuracy')}</dt><dd><strong>{format.number(session.data.accuracy, { style: 'percent' })}</strong></dd></div>
      <div><dt>{t('streak')}</dt><dd aria-live="polite"><strong>{progress.data?.streak_current ?? '—'}</strong></dd></div>
    </dl>
    <div className="panel line">
      <Button asChild><Link href="/learn">{t('backToPath')}</Link></Button>
      {(session.data.incorrect > 0 || session.data.almost > 0) &&
        <Button asChild variant="secondary"><Link href="/review/mistakes">{mistakes('title')}</Link></Button>}
    </div>
  </section>;
}
