'use client';

import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import type { LessonItem } from '@/features/admin/content';
import { Button } from '@/components/ui/button';
import { field } from './fields';

export function LessonItems({ items, onEdit, pending }: {
  items: LessonItem[];
  onEdit?: (items: LessonItem[]) => void;
  pending: boolean;
}) {
  const t = useTranslations('admin');
  const [drag, setDrag] = useState<number | null>(null);
  const editing = !!onEdit && !pending;

  function move(from: number, to: number) {
    if (!onEdit || pending || from === to || !items[from] || !items[to]) return;
    const queue = [...items];
    const [item] = queue.splice(from, 1);
    queue.splice(to, 0, item);
    onEdit(queue);
  }

  function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!onEdit || pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const concept_id = field(data, 'concept_id');
    if (items.some((item) => item.concept_id === concept_id)) return;
    const role = field(data, 'role') === 'reinforce' ? 'reinforce' : 'new';
    const position = Math.max(0, ...items.map((item) => item.position)) + 1;
    onEdit([...items, { concept_id, role, position }]);
    form.reset();
  }

  return <>
    <ol className="divide">{items.map((item, index) => <li key={item.concept_id} className={`between${editing ? ' cursor-grab' : ''}`} draggable={editing}
      onDragStart={(event) => {
        if (!editing) return;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', String(index));
        setDrag(index);
      }} onDragEnd={() => setDrag(null)} onDragOver={(event) => { if (editing && drag !== null) event.preventDefault(); }}
      onDrop={(event) => {
        if (drag === null) return;
        event.preventDefault();
        move(drag, index);
        setDrag(null);
      }}>
      <span className="small break-all">{index + 1}. {item.concept_id} · {t(item.role)}</span>
      {onEdit && <div className="line"><Button variant="secondary" disabled={!editing || index === 0} onClick={() => move(index, index - 1)}>{t('moveUp')}</Button>
        <Button variant="secondary" disabled={!editing || index === items.length - 1} onClick={() => move(index, index + 1)}>{t('moveDown')}</Button>
        <Button variant="plain" disabled={!editing} onClick={() => onEdit(items.filter((_, row) => row !== index))}>{t('remove')}</Button></div>}
    </li>)}</ol>
    {onEdit && <form onSubmit={addItem}><fieldset disabled={!editing}><div className="line line-end">
      <label className="field grow"><span>{t('conceptId')}</span><input className="control" name="concept_id" required pattern="[a-fA-F0-9\-]{36}" /></label>
      <label className="field"><span>{t('role')}</span><select className="control" name="role"><option value="new">{t('new')}</option><option value="reinforce">{t('reinforce')}</option></select></label>
      <Button variant="secondary" type="submit">{t('addItem')}</Button>
    </div></fieldset></form>}
  </>;
}
