'use client';

import { QueryClientContext } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useContext, useRef, useState, type ChangeEvent } from 'react';
import { Button } from '@/components/ui/button';
import { DownloadIcon, UploadIcon } from '@/components/ui/icons';
import { mnemonicsKey, savedWordsKey } from '@/features/study/mnemonics';
import {
  exportNotebookBackup,
  importNotebookBackup,
  parseNotebookBackup,
  previewNotebookImport,
  serializeNotebookBackup,
  type NotebookBackupV1,
  type NotebookImportDiff,
} from '@/features/study/notebook-backup';
import { resolveNotebookUserId } from '@/features/study/notebook-db';

async function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsText(file);
  });
}

export function NotebookBackupCard({ userId }: { userId?: string | null }) {
  const t = useTranslations('backup');
  const queryClient = useContext(QueryClientContext);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pending, setPending] = useState<{
    backup: NotebookBackupV1;
    diff: NotebookImportDiff;
    fileName: string;
  } | null>(null);

  async function handleExport() {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const backup = await exportNotebookBackup(userId);
      const json = serializeNotebookBackup(backup);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const stamp = backup.exportedAt.slice(0, 10);
      const link = document.createElement('a');
      link.href = url;
      link.download = `yumi-notebook-${stamp}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setStatusMessage(t('exportSuccess'));
    } catch {
      setErrorMessage(t('invalidFile'));
    } finally {
      setBusy(false);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;

    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setPending(null);

    try {
      const text = await readFileAsText(file);
      const parsed = parseNotebookBackup(text);
      if (!parsed.ok) {
        setErrorMessage(t('invalidFile'));
        return;
      }
      const diff = await previewNotebookImport(userId, parsed.data);
      setPending({ backup: parsed.data, diff, fileName: file.name });
    } catch {
      setErrorMessage(t('invalidFile'));
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmImport() {
    if (!pending) return;
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await importNotebookBackup(userId, pending.backup);
      if (queryClient) {
        const owner = resolveNotebookUserId(userId);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: mnemonicsKey(owner) }),
          queryClient.invalidateQueries({ queryKey: savedWordsKey(owner) }),
          queryClient.invalidateQueries({ queryKey: ['mistakes'] }),
        ]);
      }
      setPending(null);
      setStatusMessage(t('importSuccess'));
    } catch {
      setErrorMessage(t('invalidFile'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel stack notebook-backup-card" aria-labelledby="notebook-backup-heading">
      <div className="stack">
        <h2 id="notebook-backup-heading">{t('title')}</h2>
        <p className="small muted">{t('subtitle')}</p>
      </div>

      <div className="line backup-actions">
        <Button type="button" variant="secondary" disabled={busy} onClick={() => void handleExport()}>
          <DownloadIcon className="backup-btn-icon" width={17} height={17} />
          <span>{t('exportBtn')}</span>
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
        >
          <UploadIcon className="backup-btn-icon" width={17} height={17} />
          <span>{t('importBtn')}</span>
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          aria-label={t('importBtn')}
          onChange={(event) => void handleFileChange(event)}
        />
      </div>

      {pending && (
        <div className="backup-preview stack" role="region" aria-label={t('previewTitle')}>
          <div className="stack">
            <h3 className="backup-preview-title">{t('previewTitle')}</h3>
            <p className="small mono-value">
              {t('previewSummary', {
                mnemonics: pending.diff.mnemonics.incoming,
                saved: pending.diff.savedWords.incoming,
                mistakes: pending.diff.mistakes.incoming,
              })}
            </p>
          </div>
          <div className="line">
            <Button type="button" disabled={busy} onClick={() => void handleConfirmImport()}>
              {t('confirmImport')}
            </Button>
            <Button type="button" variant="plain" disabled={busy} onClick={() => setPending(null)}>
              {t('cancel')}
            </Button>
          </div>
        </div>
      )}

      {errorMessage && <p className="alert small" role="alert">{errorMessage}</p>}
      {statusMessage && <p className="small backup-status" role="status">{statusMessage}</p>}
    </section>
  );
}

export default NotebookBackupCard;
