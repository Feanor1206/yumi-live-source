'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import type { ExerciseProps } from './types';

export function WordBank({ exercise, disabled, onAnswer }: ExerciseProps) {
  const [selected, setSelected] = useState<string[]>([]);
  const bankButtons = useRef<Record<string, HTMLButtonElement | null>>({});
  const trayButtons = useRef<Record<string, HTMLButtonElement | null>>({});
  const tiles = exercise.tiles ?? [];
  const t = useTranslations('player');

  function addTile(id: string) {
    if (disabled || selected.includes(id)) return;
    const next = [...selected, id];
    setSelected(next);
    onAnswer(next.length ? { tile_ids: next } : null);
    const idx = tiles.findIndex((tile) => tile.tile_id === id);
    const ordered = [...tiles.slice(idx + 1), ...tiles.slice(0, idx)];
    const nextBank = ordered.find((tile) => !next.includes(tile.tile_id));
    if (nextBank) bankButtons.current[nextBank.tile_id]?.focus();
    else requestAnimationFrame(() => trayButtons.current[id]?.focus());
  }

  function removeTile(id: string) {
    if (disabled) return;
    const next = selected.filter((tile) => tile !== id);
    setSelected(next);
    onAnswer(next.length ? { tile_ids: next } : null);
    requestAnimationFrame(() => bankButtons.current[id]?.focus());
  }

  return <div className="stack" lang={exercise.answer_lang}>
    <div role="group" className="panel line" aria-label={t('answer')} aria-live="polite">{selected.map((id) => <Button ref={(node) => { trayButtons.current[id] = node; }} type="button" variant="secondary"
      disabled={disabled} key={id} onClick={() => removeTile(id)}>{tiles.find((tile) => tile.tile_id === id)?.text}</Button>)}</div>
    <div className="line">{tiles.map((tile) => {
      const used = selected.includes(tile.tile_id);
      return <Button ref={(node) => { bankButtons.current[tile.tile_id] = node; }} type="button" variant="secondary" key={tile.tile_id}
        disabled={disabled || used} aria-hidden={used || undefined} tabIndex={used ? -1 : undefined}
        onClick={() => addTile(tile.tile_id)}>{tile.text}</Button>;
    })}</div>
  </div>;
}
