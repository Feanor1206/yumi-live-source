'use client';

import { useLocale, useTranslations } from 'next-intl';
import { TideMark } from '@/player/tide-mark';
import { YumiProp } from '@/components/yumi/art';
import { correctionsFor } from '@/player/corrections';
import { useLessonMotion } from '@/player/motion';
import type { AnswerResult, Exercise, ResponseValue } from '@/player/store';

export function ResultFeedback({ item, answer, result }: {
  item: Exercise; answer: ResponseValue | null; result: AnswerResult | null;
}) {
  const t = useTranslations('player');
  const locale = useLocale();
  const feedbackRef = useLessonMotion('yumi-feedback');
  const feedback = result?.feedback;
  const message = locale === 'vi' ? feedback?.message_vi : feedback?.message_en;
  const corrections = result && result.verdict !== 'correct' ? correctionsFor(item, result, answer ?? undefined) : [];

  return <div aria-live="polite">{result && <div ref={feedbackRef} className="feedback stack yumi-inline-feedback" data-verdict={result.verdict}>
    <YumiProp prop={result.verdict === 'correct' ? 'stamp' : 'notes'} loading="eager" />
    <strong className="feedback-title">
      <TideMark verdict={result.verdict} />
      {t(result.verdict)}
    </strong>
    {message && feedback?.code !== 'WRONG_ANSWER' && <p>{message}</p>}
    {corrections.length > 0 && (item.type === 'match_pairs' ? <div>
      <p>{t('pairsToFix')}</p>
      <ul>{corrections.map(({ cue, answer }, index) => <li key={index}>
        <span lang={item.prompt_lang}>{cue}</span>{' → '}<strong lang={item.answer_lang}>{answer}</strong>
      </li>)}</ul>
    </div> : <p>{t('correctAnswer')}{' · '}<strong lang={item.answer_lang}>{corrections[0].answer}</strong></p>)}
    {!!result.diff?.length && <p lang={item.answer_lang}>{result.diff.map((part, index) => part.op === 'insert' ? <ins key={index}>{part.text}</ins>
      : part.op === 'delete' ? <del key={index}>{part.text}</del> : <span key={index}>{part.text}</span>)}</p>}
    {result.requeued_exercise && <p className="small">{t('willRetry')}</p>}
  </div>}</div>;
}
