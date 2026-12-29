'use client';

import { useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { answer, begin, retry, type PracticeUnit } from '@/features/curriculum/rounds';
import type { AppLocale } from '@/i18n/routing';
import styles from './topic-practice.module.css';

export function TopicPractice({ units, locale }: { units: PracticeUnit[]; locale: AppLocale }) {
  const [round, setRound] = useState(() => begin(units));
  const prompt = useRef<HTMLHeadingElement>(null);
  const revealId = useId();
  const vi = locale === 'vi';
  const recall = round.phase === 'recall';
  const done = round.phase === 'done';
  const active = round.queue[round.cursor];
  const titles = [...units.map((u) => u.title[locale]), vi ? 'Nhớ lại' : 'Recall'];
  const count = round.missed.length;
  const repeat = vi ? `Ôn lại ${count} thẻ` : `Review ${count} card${count === 1 ? '' : 's'}`;

  function move(next: typeof round) {
    setRound(next);
    // Keep keyboard focus at the next prompt when an action button disappears.
    prompt.current?.focus({ preventScroll: true });
  }

  if (!units.length) return <p className="panel">
    {vi ? 'Chưa có bộ thẻ sẵn sàng. Quay lại lộ trình để tiếp tục bài học.'
      : 'No topic cards are available yet. Return to your course to continue learning.'}
  </p>;

  return <div className={styles.layout}>
    <ol className={styles.sequence} aria-label={vi ? 'Các chặng luyện tập' : 'Practice steps'}>
      {titles.map((title, i) => (
        <li key={i} aria-current={!done && i === round.topic ? 'step' : undefined}>
          <span aria-hidden="true">{i < round.topic || done ? '✓' : `0${i + 1}`}</span>
          {title}
        </li>
      ))}
    </ol>
    <section className={styles.paper} aria-label={vi ? 'Thẻ luyện tập' : 'Practice card'}>
      {done ? <>
        <h2 tabIndex={-1} ref={prompt} aria-live="polite">
          {count
            ? (vi ? `Còn ${count} thẻ bạn muốn ôn` : `${count} card${count === 1 ? '' : 's'} to revisit`)
            : (vi ? 'Bạn đã ôn xong' : 'Practice complete')}
        </h2>
        <div className={styles.actions}>
          {count > 0 && <Button type="button" onClick={() => move(retry(round))}>{repeat}</Button>}
          <Button type="button" variant={count ? 'secondary' : 'primary'} onClick={() => move(begin(units))}>
            {vi ? 'Học lại từ đầu' : 'Start over'}
          </Button>
        </div>
      </> : <>
        <div className="between small">
          <strong>{titles[round.topic]}</strong>
          <span className="mono-value">{round.cursor + 1} / {round.queue.length}</span>
        </div>
        <div className={styles.prompt}>
          <p className="muted">{recall
            ? (vi ? 'Bạn sẽ nói thế nào bằng tiếng Bislama?' : 'How would you say this in Bislama?')
            : (vi ? 'Bạn hiểu thế nào?' : 'What does this mean in Vietnamese?')}</p>
          <h2 tabIndex={-1} aria-live="polite" ref={prompt} lang={recall ? 'vi' : 'bi'}>
            {recall ? active.vi : active.bi}
          </h2>
          <p className={styles.answer} id={revealId} aria-live="polite" lang={recall ? 'bi' : 'vi'}>
            {round.revealed && (recall ? active.bi : active.vi)}
          </p>
        </div>
        <div className={styles.actions}>
          {round.revealed ? <>
            <Button type="button" variant="secondary" onClick={() => move(answer(units, round, false))}>
              {vi ? 'Cần ôn' : 'Review later'}
            </Button>
            <Button type="button" onClick={() => move(answer(units, round, true))}>
              {vi ? 'Đã nhớ' : 'I knew it'}
            </Button>
          </> : <Button type="button" aria-controls={revealId} onClick={() => move({ ...round, revealed: true })}>
            {recall ? (vi ? 'Xem đáp án' : 'Show answer') : (vi ? 'Xem nghĩa' : 'Show meaning')}
          </Button>}
        </div>
      </>}
    </section>
  </div>;
}
