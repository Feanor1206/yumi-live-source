'use client';

import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { buildScene } from '@/features/curriculum/dialogue';
import type { PracticeUnit } from '@/features/curriculum/rounds';
import type { AppLocale } from '@/i18n/routing';
import styles from './conversation.module.css';

export function Conversation({ units, locale }: { units: PracticeUnit[]; locale: AppLocale }) {
  const [scene, setScene] = useState<'morning' | 'cafe'>('morning');
  const morning = buildScene(units, 'morning');
  const cafe = buildScene(units, 'cafe');
  if (!morning.length) return null;
  const vi = locale === 'vi';
  return <div className="stack">
    {cafe.length > 0 && <div className="line" role="group" aria-label={vi ? 'Chọn tình huống' : 'Choose a scene'}>
      <Button type="button" variant={scene === 'morning' ? 'primary' : 'secondary'}
        aria-pressed={scene === 'morning'} onClick={() => setScene('morning')}>
        {vi ? 'Chào hỏi' : 'Greetings'}
      </Button>
      <Button type="button" variant={scene === 'cafe' ? 'primary' : 'secondary'}
        aria-pressed={scene === 'cafe'} onClick={() => setScene('cafe')}>
        {vi ? 'Ở quán ăn' : 'At a café'}
      </Button>
    </div>}
    <Scene key={scene} turns={scene === 'morning' ? morning : cafe} locale={locale} />
  </div>;
}

function Scene({ turns, locale }: { turns: ReturnType<typeof buildScene>; locale: AppLocale }) {
  const [step, setStep] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [firstMiss, setFirstMiss] = useState<number | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const vi = locale === 'vi';
  if (!turns.length) return null;
  const transcript = step === turns.length;
  const recall = step > turns.length;
  const turn = turns[step < turns.length ? step : firstMiss ?? 1];
  const choice = turn.choices.find((item) => item.id === selected);
  const correct = choice?.id === turn.answer.id;
  const spoken = 'bi' in turn.partner;
  const speaker = spoken ? (vi ? 'Người bạn' : 'Friend') : (vi ? 'Tình huống' : 'Situation');
  const learner = vi ? 'Bạn' : 'You';
  const title = transcript ? (vi ? 'Cuộc trò chuyện' : 'Your conversation')
    : recall ? (vi ? 'Thử nhớ lại' : 'Recall')
      : spoken ? (vi ? 'Gặp bạn buổi sáng' : 'A morning encounter')
        : (vi ? 'Gọi món và nước' : 'Ordering food and water');

  function next() {
    setSelected(null);
    if (recall) setFirstMiss(null);
    setStep(recall ? 0 : step + 1);
    heading.current?.focus({ preventScroll: true });
  }

  return <section className={styles.scene} aria-labelledby="scene-heading">
    <div className="between">
      <h2 id="scene-heading" tabIndex={-1} ref={heading}>{title}</h2>
      {!recall && !transcript && <span className="chip mono-value">
        {vi ? 'Lượt' : 'Turn'} {step + 1} / {turns.length}
      </span>}
    </div>
    {transcript ? <>
      <ol className={styles.transcript}>
        {turns.flatMap(({ partner, answer }, index) =>
          [partner, answer].map((line, side) => <li key={index * 2 + side}>
            <span>{side ? learner : speaker}</span>
            {'bi' in line ? <>
              <strong lang="bi">{line.bi}</strong>
              <span lang="vi">{line.vi}</span>
            </> : <span>{line[locale]}</span>}
          </li>))}
      </ol>
      <Button type="button" onClick={next}>{vi ? 'Thử nhớ lại' : 'Test your recall'}</Button>
    </> : <>
      <div className={styles.panel} key={step}>
        <div className={styles.question} aria-live="polite">
          <span className="small">{recall ? (vi ? 'Nói bằng tiếng Bislama' : 'Say it in Bislama') : speaker}</span>
          {recall ? <p lang="vi">{turn.answer.vi}</p> : 'bi' in turn.partner ? <>
            <p lang="bi">{turn.partner.bi}</p>
            <span lang="vi">{turn.partner.vi}</span>
          </> : <p>{turn.partner[locale]}</p>}
        </div>
        <fieldset className={styles.picker}>
          <legend>{recall ? (vi ? 'Chọn câu tương ứng.' : 'Choose the matching line.') : turn.intent[locale]}</legend>
          {turn.choices.map((option) => (
            <button type="button" key={option.id} lang="bi" className={styles.option}
              aria-pressed={selected === option.id} disabled={correct}
              onClick={() => {
                setSelected(option.id);
                if (!recall && option.id !== turn.answer.id) setFirstMiss((prior) => prior ?? step);
              }}>
              {option.bi}
            </button>
          ))}
        </fieldset>
      </div>
      <div className={styles.feedback}>
        <p role="status">{choice && <>
          <strong>{correct ? (vi ? 'Đúng rồi. ' : 'Correct. ') : (vi ? 'Thử lại nhé. ' : 'Try again. ')}</strong>
          {vi ? 'Câu này nghĩa là ' : 'This means '}“<span lang="vi">{choice.vi}</span>”.{' '}
          {correct ? turn.reason[locale] : turn.intent[locale]}
        </>}</p>
        {correct && <Button type="button" onClick={next}>
          {recall ? (vi ? 'Thử lại hội thoại' : 'Replay conversation') :
            step + 1 === turns.length ? (vi ? 'Xem hội thoại' : 'Read conversation') : (vi ? 'Tiếp tục' : 'Continue')}
        </Button>}
      </div>
    </>}
  </section>;
}
