'use client';

import { useTranslations } from 'next-intl';
import type { ExerciseProps } from './types';

export function TranslateTyping({ exercise, disabled, onAnswer }: ExerciseProps) {
  const t = useTranslations('player');
  return <label className="field"><span>{t('answer')}</span>
    <input className="control" lang={exercise.answer_lang} maxLength={500} autoComplete="off" disabled={disabled}
      onChange={(event) => onAnswer(event.currentTarget.value.trim() ? { text: event.currentTarget.value } : null)} />
  </label>;
}
