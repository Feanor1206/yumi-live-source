'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Link } from '@/i18n/navigation';
import { parseIsoWeek } from '@/features/study/analytics';
import { useWeeklyLeaderboard } from '@/features/study/hooks';
import { LoadError, Loading } from '@/components/status';
import { Button } from '@/components/ui/button';
import { YumiArtHeader } from '@/components/yumi/art';

export function LeaderboardPage() {
  const t = useTranslations('study');
  const lb = useTranslations('leaderboard');
  const common = useTranslations('common');
  const [week, setWeek] = useState('');
  const board = useWeeklyLeaderboard(week);
  const parsedWeek = board.data ? parseIsoWeek(board.data.week) : null;
  const formattedWeek = board.data
    ? (parsedWeek ? lb('weekDisplay', { week: parsedWeek.week, year: parsedWeek.year }) : board.data.week)
    : '';

  return <section className="stack-large">
    <YumiArtHeader title={common('leaderboard')} detail={t('boardIntro')} motif="reward" beat={board.data?.me ? board.data.week : undefined} />
    <form className="line board-filter" onSubmit={(event) => { event.preventDefault(); setWeek(String(new FormData(event.currentTarget).get('week') ?? '')); }}>
      <label className="field"><span>{lb('week')}</span><input className="control" name="week" type="week" /></label>
      <Button type="submit" variant="secondary">{t('show')}</Button>
    </form>
    {board.isError ? <LoadError retry={() => void board.refetch()} /> : !board.data ? <Loading /> : <div className="panel stack">
      <div className="between"><h2>{formattedWeek}</h2>{board.data.me && <p className="chip mono-value">{t('yourRank', { rank: board.data.me.rank })}</p>}</div>
      {board.data.items.length ? <div className="scroll-table"><table className="table">
        <thead><tr>
          <th scope="col">{t('rank')}</th>
          <th scope="col">{t('learner')}</th>
          <th scope="col" className="leaderboard-xp">XP</th>
        </tr></thead>
        <tbody>{board.data.items.map((item) => {
          const isMe = board.data.me?.user_id === item.user_id;
          return <tr key={item.user_id} className={isMe ? 'leaderboard-me' : undefined} data-current-user={isMe ? 'true' : undefined}>
            <td className="mono-value">{item.rank}</td>
            <th scope="row">
              <span className="leaderboard-learner">
                <span>{item.display_name}</span>
                {isMe && <span className="chip leaderboard-you">{t('you')}</span>}
              </span>
            </th>
            <td className="leaderboard-xp mono-value">{item.xp}</td>
          </tr>;
        })}</tbody>
      </table></div> : <div className="stack study-empty-panel">
        <p className="muted">{common('empty')}</p>
        <div><Button asChild><Link href="/learn">{lb('emptyCta')}</Link></Button></div>
      </div>}
    </div>}
  </section>;
}
