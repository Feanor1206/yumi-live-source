'use client';

import dynamic from 'next/dynamic';
import { useFormatter, useTranslations } from 'next-intl';
import { useMemo, useSyncExternalStore, type FormEvent } from 'react';
import { problemStatus } from '@/features/errors';
import type { AppLocale } from '@/i18n/routing';
import { usePathname, useRouter } from '@/i18n/navigation';
import {
  isSoundEffectsEnabled,
  playChime,
  setSoundEffectsEnabled,
  subscribeSoundEffects,
} from '@/features/audio/tactile-chimes';
import { useCurrentUser, useUpdateProfile, type User } from '@/features/auth/hooks';
import { useProgressSummary } from '@/features/learn/hooks';
import { dailyGoalOptions } from '@/features/learn/schedule';
import {
  useChangePassword,
  useWordStrengths,
  useXpHistory,
} from '@/features/study/hooks';
import { LoadError, Loading } from '@/components/status';
import { Button } from '@/components/ui/button';
import { VolumeIcon, VolumeOffIcon } from '@/components/ui/icons';
import { YumiArtHeader, YumiProp } from '@/components/yumi/art';
import { FsrsForecastCard } from './fsrs-forecast-card';
import { StudyHeatmap } from './study-heatmap';

const NotebookBackupCard = dynamic(() => import('./notebook-backup-card'), {
  ssr: false,
  loading: () => <Loading />,
});

function formatHistoryDay(day: string, format: ReturnType<typeof useFormatter>) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return day;
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return day;
  return format.dateTime(date, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function SoundEffectsToggle() {
  const common = useTranslations('common');
  const soundEnabled = useSyncExternalStore(
    subscribeSoundEffects,
    isSoundEffectsEnabled,
    () => true,
  );

  function toggleSound() {
    const next = !soundEnabled;
    setSoundEffectsEnabled(next);
    if (next) playChime('tileTap');
  }

  return (
    <div className="profile-sound-row">
      <button
        type="button"
        className="concept-action-chip profile-sound-toggle"
        aria-pressed={soundEnabled}
        onClick={toggleSound}
      >
        {soundEnabled ? (
          <VolumeIcon width={17} height={17} />
        ) : (
          <VolumeOffIcon width={17} height={17} />
        )}
        <span>{soundEnabled ? common('soundOn') : common('soundOff')}</span>
      </button>
    </div>
  );
}

function ProfileForms({ user }: { user: User }) {
  const t = useTranslations('study');
  const common = useTranslations('common');
  const learn = useTranslations('learn');
  const auth = useTranslations('auth');
  const update = useUpdateProfile();
  const password = useChangePassword();
  const router = useRouter();
  const path = usePathname();
  const initial = (user.display_name.trim()[0] || user.email[0] || 'Y').toUpperCase();

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const display_name = String(data.get('name') ?? '').trim();
    const timezone = String(data.get('timezone') ?? '').trim();
    if (!display_name || !timezone) return;
    const language: AppLocale = data.get('locale') === 'en' ? 'en' : 'vi';
    const goal = dailyGoalOptions.find((xp) => String(xp) === data.get('goal')) ?? user.daily_goal_xp;
    update.mutate({ display_name, timezone, ui_lang: language, daily_goal_xp: goal },
      { onSuccess: () => { if (language !== user.ui_lang) router.replace(path, { locale: language }); } });
  }

  function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    password.mutate({ current_password: String(data.get('current_password')), new_password: String(data.get('new_password')) }, { onSuccess: () => form.reset() });
  }

  return <>
    <form className="panel stack" onSubmit={saveProfile}>
      <div className="profile-account-header">
        <span className="profile-avatar" aria-hidden="true">{initial}</span>
        <div className="profile-account-meta">
          <h2>{t('accountDetails')}</h2>
          <p className="muted small profile-email">{user.email}</p>
        </div>
      </div>
      <label className="field"><span>{auth('displayName')}</span><input className="control" required maxLength={40} name="name" defaultValue={user.display_name} /></label>
      <label className="field"><span>{learn('timezone')}</span><input className="control" required maxLength={64} name="timezone" defaultValue={user.timezone} /></label>
      <label className="field"><span>{common('language')}</span><select className="control" name="locale" defaultValue={user.ui_lang}>
        <option value="vi">{common('vi')}</option><option value="en">{common('en')}</option>
      </select></label>
      <label className="field"><span>{learn('goal')}</span><select className="control" name="goal" defaultValue={user.daily_goal_xp}>
        {dailyGoalOptions.map((xp) => <option value={xp} key={xp}>{learn('goalOption', { xp })}</option>)}
      </select></label>
      <SoundEffectsToggle />
      {update.isError && <LoadError />}{update.isSuccess &&
        <p className="yumi-sent" role="status"><YumiProp prop="stamp" />{t('saved')}</p>}
      <div><Button type="submit" disabled={update.isPending}>{common('save')}</Button></div>
    </form>
    <form className="panel stack" onSubmit={savePassword}>
      <h2>{t('changePassword')}</h2>
      <label className="field"><span>{t('currentPassword')}</span><input className="control" name="current_password" type="password" maxLength={128} autoComplete="current-password" required /></label>
      <label className="field"><span>{t('newPassword')}</span><input className="control" name="new_password" type="password" minLength={8} maxLength={128} autoComplete="new-password" required /></label>
      {password.isError && <p className="alert" role="alert">{problemStatus(password.error) === 403 ? t('wrongPassword') : common('error')}</p>}
      {password.isSuccess && <p className="yumi-sent" role="status"><YumiProp prop="stamp" />{t('saved')}</p>}
      <div><Button type="submit" disabled={password.isPending}>{t('changePassword')}</Button></div>
    </form>
  </>;
}

export function ProfilePage() {
  const common = useTranslations('common');
  const t = useTranslations('study');
  const format = useFormatter();
  const user = useCurrentUser();
  const course = user.data?.active_course_id ?? null;
  const history = useXpHistory(28);
  const progress = useProgressSummary();
  const learnedWords = useWordStrengths(course);
  const recentHistory = useMemo(
    () => (history.data ? history.data.slice(-14) : []),
    [history.data],
  );
  const maxXp = Math.max(1, progress.data?.daily_goal_xp ?? 0, ...recentHistory.map((day) => day.xp));

  return <section className="stack-large">
    <YumiArtHeader title={common('profile')} detail={t('profileIntro')} motif="trail" />
    <div className="profile-body">
      <div className="stack-large">
        {user.data ? <ProfileForms user={user.data} /> : <Loading />}
        <NotebookBackupCard userId={user.data?.id} />
      </div>
      <div className="stack-large">
        <section className="panel stack profile-history-card">
          <div className="profile-history-header">
            <h2>{t('history')}</h2>
            {progress.data && <span className="chip mono-value profile-xp-chip">{progress.data.xp_total} XP</span>}
          </div>
          {history.isError ? <LoadError retry={() => void history.refetch()} /> : !history.data ? <Loading />
            : history.data.length ? <>
              <StudyHeatmap
                history={history.data}
                today={progress.data?.today}
                dailyGoalXp={progress.data?.daily_goal_xp ?? user.data?.daily_goal_xp}
                days={28}
              />
              <ul className="divide xp-history-list">
                {recentHistory.map((day) => {
                  const ratio = day.xp > 0 ? Math.max(0.06, Math.min(1, day.xp / maxXp)) : 0;
                  return <li className="xp-history-row" key={day.day} data-goal-met={day.goal_met ? 'true' : 'false'}>
                    <time className="xp-history-date small" dateTime={day.day}>{formatHistoryDay(day.day, format)}</time>
                    <span className="xp-bar-track" aria-hidden="true">
                      <span
                        className="xp-bar-fill"
                        data-goal-met={day.goal_met ? 'true' : 'false'}
                        style={{ transform: `scaleX(${Number(ratio.toFixed(4))})` }}
                      />
                    </span>
                    <strong className="xp-history-value mono-value small">{day.xp} XP</strong>
                  </li>;
                })}
              </ul>
            </> : <p className="muted">{t('historyEmpty')}</p>}
        </section>
        {course && <FsrsForecastCard words={learnedWords} userId={user.data?.id} />}
      </div>
    </div>
  </section>;
}
