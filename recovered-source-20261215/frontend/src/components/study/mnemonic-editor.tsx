'use client';

import { useId, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { useDeleteMnemonic, useSaveMnemonic } from '@/features/study/mnemonic-hooks';
import {
  MAX_MNEMONIC_IMAGERY_LENGTH,
  MAX_MNEMONIC_KEYWORD_LENGTH,
  type MnemonicEntry,
} from '@/features/study/mnemonics';

export function MnemonicEditor({ id, conceptId, userId, initial, onClose }: {
  id?: string;
  conceptId: string;
  userId?: string | null;
  initial?: MnemonicEntry;
  onClose?: () => void;
}) {
  const t = useTranslations('mnemonics');
  const common = useTranslations('common');
  const errorId = useId();
  const [keyword, setKeyword] = useState(initial?.keyword ?? '');
  const [imagery, setImagery] = useState(initial?.imagery ?? '');
  const [emptyError, setEmptyError] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const save = useSaveMnemonic(userId);
  const remove = useDeleteMnemonic(userId);
  const mutationError = save.isError || remove.isError;

  function clearMutationErrors() {
    if (save.isError) save.reset?.();
    if (remove.isError) remove.reset?.();
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearMutationErrors();
    if (!keyword.trim() && !imagery.trim()) {
      setEmptyError(true);
      return;
    }
    setEmptyError(false);
    setStatusMessage(null);
    save.mutate(
      { conceptId, keyword, imagery },
      { onSuccess: () => setStatusMessage(t('saved')) },
    );
  }

  function handleDelete() {
    clearMutationErrors();
    setEmptyError(false);
    setStatusMessage(null);
    remove.mutate(conceptId, {
      onSuccess: () => {
        setKeyword('');
        setImagery('');
        setStatusMessage(t('removed'));
      },
    });
  }

  return <form id={id} className="mnemonic-editor stack" onSubmit={handleSave} aria-label={t('title')}>
    <label className="field">
      <span>{t('soundAlike')}</span>
      <input
        className="control"
        value={keyword}
        maxLength={MAX_MNEMONIC_KEYWORD_LENGTH}
        placeholder={t('soundAlikePlaceholder')}
        aria-invalid={emptyError ? true : undefined}
        aria-describedby={emptyError ? errorId : undefined}
        onChange={(event) => {
          setKeyword(event.currentTarget.value);
          if (emptyError) setEmptyError(false);
          clearMutationErrors();
        }}
      />
      <span className="small muted mono-value">{t('charsLeft', { count: MAX_MNEMONIC_KEYWORD_LENGTH - keyword.length })}</span>
    </label>
    <label className="field">
      <span>{t('mentalImage')}</span>
      <textarea
        className="control"
        rows={2}
        value={imagery}
        maxLength={MAX_MNEMONIC_IMAGERY_LENGTH}
        placeholder={t('mentalImagePlaceholder')}
        aria-invalid={emptyError ? true : undefined}
        aria-describedby={emptyError ? errorId : undefined}
        onChange={(event) => {
          setImagery(event.currentTarget.value);
          if (emptyError) setEmptyError(false);
          clearMutationErrors();
        }}
      />
      <span className="small muted mono-value">{t('charsLeft', { count: MAX_MNEMONIC_IMAGERY_LENGTH - imagery.length })}</span>
    </label>
    {emptyError && <p id={errorId} className="alert small" role="alert">{t('emptyError')}</p>}
    {!emptyError && mutationError && <p className="alert small" role="alert">{t('saveError')}</p>}
    {statusMessage && <p className="small" role="status">{statusMessage}</p>}
    <div className="line">
      <Button type="submit" disabled={save.isPending || remove.isPending}>{t('save')}</Button>
      {initial && (
        <Button type="button" variant="danger" disabled={save.isPending || remove.isPending} onClick={handleDelete}>
          {t('delete')}
        </Button>
      )}
      {onClose && (
        <Button type="button" variant="plain" onClick={onClose}>{common('close')}</Button>
      )}
    </div>
  </form>;
}

export default MnemonicEditor;
