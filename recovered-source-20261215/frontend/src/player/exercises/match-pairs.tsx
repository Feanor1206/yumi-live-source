'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { ExerciseProps } from './types';

export function MatchPairs({ exercise, disabled, onAnswer }: ExerciseProps) {
  const play = useTranslations('play');
  const [left, setLeft] = useState<string>();
  const [pairs, setPairs] = useState<{ left_id: string; right_id: string }[]>([]);
  const leftButtons = useRef<Record<string, HTMLButtonElement | null>>({});
  const leftItems = exercise.left_items ?? [];

  function pair(rightId: string) {
    if (!left || disabled) return;
    const next = pairs.filter((item) => item.left_id !== left && item.right_id !== rightId).concat({ left_id: left, right_id: rightId });
    setPairs(next);
    setLeft(undefined);
    onAnswer(next.length === leftItems.length ? { pairs: next } : null);
    const nextUnpaired = leftItems.find((item) => item.item_id !== left && !next.some((entry) => entry.left_id === item.item_id));
    if (nextUnpaired) leftButtons.current[nextUnpaired.item_id]?.focus();
  }

  return <div className="grid grid-cols-2 gap-3">
    <div className="stack min-w-0">{leftItems.map((item, index) => {
      const paired = pairs.some((entry) => entry.left_id === item.item_id);
      return <button ref={(node) => { leftButtons.current[item.item_id] = node; }} className="choice" key={item.item_id}
        type="button" disabled={disabled} lang={exercise.prompt_lang} data-paired={paired || undefined}
        aria-pressed={left === item.item_id} onClick={() => setLeft(item.item_id)}>
        <span className="choice-key" aria-hidden="true">{index + 1}</span>
        <span>{item.text}</span>
        {paired && <span className="sr-only">{`, ${play('paired')} ${index + 1}`}</span>}
      </button>;
    })}</div>
    <div className="stack min-w-0">{exercise.right_items?.map((item) => {
      const match = pairs.find((entry) => entry.right_id === item.item_id);
      const number = match && leftItems.findIndex((entry) => entry.item_id === match.left_id) + 1;
      return <button className="choice" key={item.item_id} type="button" disabled={disabled} aria-disabled={disabled || !left}
        lang={exercise.answer_lang} data-paired={number ? 'true' : undefined} onClick={() => pair(item.item_id)}>
        {number ? <span className="choice-key" aria-hidden="true">{number}</span> : null}
        <span>{item.text}</span>
        {number ? <span className="sr-only">{`, ${play('paired')} ${number}`}</span> : null}
      </button>;
    })}</div>
  </div>;
}
