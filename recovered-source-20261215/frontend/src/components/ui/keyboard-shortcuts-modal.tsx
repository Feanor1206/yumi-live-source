'use client';

import '@/app/styles/shortcuts-modal.css';
import { useEffect, useId, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { KeyboardIcon } from '@/components/ui/icons';

type ShortcutRow = {
  id: string;
  keys: readonly string[];
  range?: true;
  label: string;
};

export function KeyboardShortcutsModal({ onClose }: { onClose: () => void }) {
  const t = useTranslations('shortcuts');
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus();
      }
    };
  }, []);

  const globalRows: ShortcutRow[] = [
    { id: 'help', keys: ['?'], label: t('openHelp') },
    { id: 'yumi', keys: ['Y'], label: t('openYumi') },
    { id: 'search', keys: ['/'], label: t('focusSearch') },
  ];

  const drillRows: ShortcutRow[] = [
    { id: 'audio', keys: ['Space'], label: t('playAudio') },
    { id: 'slow', keys: ['S'], label: t('playSlow') },
    { id: 'choice', keys: ['1', '4'], range: true, label: t('pickChoice') },
    { id: 'check', keys: ['Enter'], label: t('checkNext') },
    { id: 'hint', keys: ['H'], label: t('showHint') },
  ];

  const renderRows = (rows: readonly ShortcutRow[]) => (
    <ul className="yumi-shortcuts-list">
      {rows.map((row) => (
        <li key={row.id} className="yumi-shortcuts-row">
          <span className="yumi-shortcuts-label">{row.label}</span>
          <span className="yumi-shortcuts-keys">
            {row.range && row.keys.length === 2 ? (
              <>
                <kbd className="yumi-kbd">{row.keys[0]}</kbd>
                <span className="yumi-shortcuts-sep" aria-hidden="true">–</span>
                <kbd className="yumi-kbd">{row.keys[1]}</kbd>
              </>
            ) : (
              row.keys.map((key) => (
                <kbd key={key} className="yumi-kbd">{key}</kbd>
              ))
            )}
          </span>
        </li>
      ))}
    </ul>
  );

  return (
    <div
      className="yumi-shortcuts-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="yumi-shortcuts-dialog"
      >
        <div className="yumi-shortcuts-head">
          <div className="yumi-shortcuts-title-wrap">
            <span className="yumi-shortcuts-badge" aria-hidden="true">
              <KeyboardIcon />
            </span>
            <h2 id={titleId} className="yumi-shortcuts-title">{t('title')}</h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="yumi-shortcuts-close"
            aria-label={t('close')}
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <section className="yumi-shortcuts-group" aria-label={t('groupGlobal')}>
          <h3 className="yumi-shortcuts-group-title">{t('groupGlobal')}</h3>
          {renderRows(globalRows)}
        </section>

        <section className="yumi-shortcuts-group" aria-label={t('groupDrills')}>
          <h3 className="yumi-shortcuts-group-title">{t('groupDrills')}</h3>
          {renderRows(drillRows)}
        </section>
      </div>
    </div>
  );
}
