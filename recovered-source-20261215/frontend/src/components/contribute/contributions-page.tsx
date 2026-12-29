'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useCurrentUser } from '@/features/auth/hooks';
import { contributionsThisWeek, keeperGoal } from '@/features/contribute/weekly';
import {
  useConsent, useContributionStats, useContributorProfile, useMyContributions, useWithdrawConsent,
} from '@/features/contribute/hooks';
import { LoadError, Loading } from '@/components/status';
import { Button } from '@/components/ui/button';
import { CheckIcon } from '@/components/ui/icons';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import { YumiArtHeader } from '@/components/yumi/art';
import { ConsentForm, ProfileFields, profileFields } from './consent-form';
import { Submission } from './submission';
import { WeeklyChallenge } from './weekly-challenge';

export function ContributionsPage() {
  const t = useTranslations('contribution');
  const common = useTranslations('common');
  const format = useFormatter();
  const user = useCurrentUser();
  const consent = useConsent();
  const accepted = !!consent.data?.accepted_version && consent.data.accepted_version === consent.data.current_version;
  const stats = useContributionStats(accepted);
  const history = useMyContributions(accepted);
  const approved = useMyContributions(accepted, 'accepted');
  const profile = useContributorProfile();
  const withdraw = useWithdrawConsent();
  const [openedAt] = useState(Date.now);
  const {
    open: confirmWithdraw,
    setOpen: setConfirmWithdraw,
    close: closeWithdraw,
    triggerRef: withdrawTrigger,
    cancelRef: cancelWithdraw,
  } = useConfirmDialog();
  const approvedCount = approved.data?.length ?? 0;

  return <section className="stack-large">
    <YumiArtHeader title={common('contribute')} detail={t('intro')} motif="community"
      beat={history.data?.length || undefined} />
    {consent.isError ? <LoadError retry={() => void consent.refetch()} /> : !consent.data ? <Loading /> : !accepted
      ? <ConsentForm profile={consent.data.profile} /> : <>
        <WeeklyChallenge
          sent={history.data && user.data
            ? contributionsThisWeek(history.data, new Date(history.dataUpdatedAt || openedAt), user.data.timezone)
            : undefined}
          retry={history.isError ? () => void history.refetch() : undefined}
        />
        <section className="panel stack" aria-labelledby="contributor-recognition-title">
          <div className="between">
            <h2 id="contributor-recognition-title">{t('recognition')}</h2>
            {approved.data && approvedCount >= keeperGoal &&
              <span className="chip line"><CheckIcon width={18} height={18} />{t('keeper')}</span>}
          </div>
          {approved.isError ? <LoadError retry={() => void approved.refetch()} /> : approved.data ? <>
            <progress className="progress-meter keeper-progress" max={keeperGoal}
              value={Math.min(approvedCount, keeperGoal)} aria-label={t('recognition')} />
            <p className="mono-value">{t('keeperProgress', { count: approvedCount, goal: keeperGoal })}</p>
          </> : <Loading />}
        </section>
        <section className="stack" aria-labelledby="contribution-corpus-title">
          <h2 id="contribution-corpus-title">{t('corpus')}</h2>
          {stats.isError ? <LoadError retry={() => void stats.refetch()} /> : stats.data
            ? <dl className="score-grid">
              <div><dt>{t('totalTranslations')}</dt><dd><strong className="mono-value">{format.number(stats.data.translations_accepted.bi + stats.data.translations_accepted.vi)}</strong></dd></div>
              <div><dt>{t('totalMinutes')}</dt><dd><strong className="mono-value">{format.number(stats.data.recorded_minutes_accepted.bi + stats.data.recorded_minutes_accepted.vi, { maximumFractionDigits: 2 })}</strong></dd></div>
              <div><dt>{t('contributors')}</dt><dd><strong className="mono-value">{format.number(stats.data.contributors)}</strong></dd></div>
            </dl> : <Loading />}
        </section>
        {history.data && <section className="panel stack"><h2>{t('mySubmissions')}</h2>
          {history.data.length ? <ul className="divide">
            {history.data.map((item) => <li key={item.id} className="stack">
              <Submission item={item} />
              <time className="small muted" dateTime={item.created_at}>
                {format.dateTime(new Date(item.created_at), { dateStyle: 'medium' })}
              </time>
            </li>)}
          </ul> : <p className="muted">{t('noSubmissions')}</p>}
        </section>}
        <details className="panel"><summary>{t('profileOptional')}</summary>
          <form className="stack pt-4" onSubmit={(event) => { event.preventDefault(); profile.mutate(profileFields(event.currentTarget)); }}>
            <ProfileFields initial={consent.data.profile} />
            {profile.isError && <LoadError />}{profile.isSuccess && <p role="status">{t('saved')}</p>}
            <div><Button type="submit" disabled={profile.isPending}>{common('save')}</Button></div>
          </form>
        </details>
        <div className="panel stack contribute-withdraw-panel">
          {confirmWithdraw ? <div className="stack" role="alertdialog" aria-labelledby="withdraw-confirm-text">
            <p id="withdraw-confirm-text">{t('confirmWithdraw')}</p>
            <div className="line">
              <Button ref={cancelWithdraw} type="button" variant="secondary" onClick={closeWithdraw}>{common('back')}</Button>
              <Button type="button" variant="danger" disabled={withdraw.isPending}
                onClick={() => withdraw.mutate(undefined, { onSuccess: () => setConfirmWithdraw(false) })}>{t('withdraw')}</Button>
            </div>
          </div> : <div>
            <Button ref={withdrawTrigger} type="button" variant="danger" onClick={() => setConfirmWithdraw(true)}>{t('withdraw')}</Button>
          </div>}
          {withdraw.isError && <LoadError />}
        </div>
      </>}
  </section>;
}
