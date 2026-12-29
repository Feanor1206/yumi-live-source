'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { YumiArtHeader, YumiProp } from '@/components/yumi/art';
import { CheckIcon } from '@/components/ui/icons';
import { advanceCompound, gradeCompound, startCompoundRound, type CompoundQuestion, type CompoundRound } from '@/features/play/compounds';
import { emitYumiReaction } from '@/features/yumi/pet-events';
import { useLessonMotion } from '@/player/motion';
import { TideMark } from '@/player/tide-mark';

function Guess({ question, choice, number, total, submit, next }: {
  question: CompoundQuestion;
  choice: number | null;
  number: number;
  total: number;
  submit: (option: number) => void;
  next: () => void;
}) {
  const t = useTranslations('compounds');
  const locale = useLocale() === 'vi' ? 'vi' : 'en';
  const [selected, setSelected] = useState<number | null>(null);
  const word = useRef<HTMLHeadingElement>(null);
  const explanation = useRef<HTMLHeadingElement>(null);
  const motion = useLessonMotion('yumi-feedback');
  const revealed = choice !== null;
  const { entry, options } = question;
  const progress = t('progress', { number, total });
  const answered = revealed ? number : number - 1;

  useEffect(() => {
    (revealed ? explanation : word).current?.focus();
  }, [revealed]);

  return <section className="panel stack-large">
    <div className="stack">
      <div className="compound-progress">
        <span className="small muted" aria-hidden="true">{progress}</span>
        <progress className="progress-meter" aria-label={progress} value={answered} max={total} />
      </div>
      <h2 ref={word} className="compound-word" lang="bi" tabIndex={-1}>{entry.word}</h2>
    </div>
    <form className="stack" onSubmit={(event) => {
      event.preventDefault();
      if (!revealed && selected !== null) submit(selected);
    }}>
      <fieldset className="compound-options" disabled={revealed}>
        <legend>{t('prompt')}</legend>
        {options.map(({ text, correct }, index) => <label className="choice compound-option" key={text[locale]}
          data-correct={revealed && correct}>
          <input type="radio" name="meaning" value={index} checked={selected === index}
            onChange={() => setSelected(index)} />
          <span>{text[locale]}</span>
          {revealed && correct && <CheckIcon width={20} height={20} />}
        </label>)}
      </fieldset>
      {!revealed && <div><Button type="submit" disabled={selected === null}>{t('confirm')}</Button></div>}
    </form>
    {revealed && <section className="compound-reveal stack" aria-labelledby="compound-explanation" ref={motion}>
      <div className="stack yumi-inline-feedback">
        <YumiProp prop="notes" loading="eager" />
        <p className="small feedback-title" role="status">
          <TideMark verdict={options[choice]?.correct ? 'correct' : 'incorrect'} />
          {t(options[choice]?.correct ? 'right' : 'wrong')}
        </p>
        <h3 id="compound-explanation" ref={explanation} tabIndex={-1}>{t('breakdown')}</h3>
        <p>{t('meaning')}{' · '}<strong>{entry.meaning[locale]}</strong></p>
      </div>
      <dl className="compound-parts">
        {entry.parts.map((part) => <div key={part.word}>
          <dt lang="bi">{part.word}</dt>
          <dd>{part.meaning[locale]}</dd>
        </div>)}
      </dl>
      <p>{entry.explanation[locale]}</p>
      <div className="between">
        <a className="text-link small" href={'https://apics-online.info/sentences/' + entry.source}
          target="_blank" rel="noreferrer">{t('source')}</a>
        <Button onClick={next}>{t(number === total ? 'showResult' : 'next')}</Button>
      </div>
    </section>}
  </section>;
}

function CompoundResult({ score, total, restart }: { score: number; total: number; restart: () => void }) {
  const t = useTranslations('compounds');
  const play = useTranslations('play');
  const heading = useRef<HTMLHeadingElement>(null);
  const celebrated = useRef(false);
  const motion = useLessonMotion('yumi-result');

  useEffect(() => {
    heading.current?.focus();
    if (!celebrated.current) {
      celebrated.current = true;
      emitYumiReaction('celebrate');
    }
  }, []);

  return <section className="panel stack-large yumi-inline-feedback" ref={motion}>
    <YumiProp prop="stamp" loading="eager" />
    <h2 ref={heading} tabIndex={-1}>{t('finished')}</h2>
    <p>{t('score', { score, total })}</p>
    <div><Button onClick={restart}>{play('again')}</Button></div>
  </section>;
}

export function CompoundGame() {
  const t = useTranslations('compounds');
  const [round, setRound] = useState<CompoundRound | null>(null);
  const question = round?.questions[round.index];
  const play = () => setRound(startCompoundRound());

  return <section className="compound-game stack-large" aria-labelledby="compound-title">
    <YumiArtHeader headingId="compound-title" title={t('title')} detail={t('intro')} motif="journal">
      {!round && <div><Button onClick={play}>{t('start')}</Button></div>}
    </YumiArtHeader>
    {round && question
      ? <Guess key={question.entry.source} question={question} choice={round.choice}
        number={round.index + 1} total={round.questions.length}
        submit={(option) => {
          if (round.choice !== null) return;
          emitYumiReaction(question.options[option]?.correct ? 'celebrate' : 'encourage');
          setRound((current) => current && current.index === round.index ? gradeCompound(current, option) : current);
        }}
        next={() => setRound((current) => current && advanceCompound(current))} />
      : round && <CompoundResult score={round.score} total={round.questions.length} restart={play} />}
    <footer className="small muted compound-credit">
      <p>{t('credit')}</p>
      <div className="line">
        <a href="https://apics-online.info/contributions/23" className="text-link" target="_blank" rel="noreferrer">{t('corpus')}</a>
        <a href="https://creativecommons.org/licenses/by/4.0/" className="text-link" target="_blank" rel="noreferrer">CC BY 4.0</a>
      </div>
    </footer>
  </section>;
}
