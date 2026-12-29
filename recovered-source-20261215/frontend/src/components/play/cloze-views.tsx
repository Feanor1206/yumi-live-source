'use client';

import type { RefObject } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import type { ClozeAttribution, ClozeInputMode, ClozeSummary } from '@/features/play/cloze';

export function attributionTitleKey(kind: ClozeAttribution['kind']): 'sourcePublished' | 'sourcePeaceCorps' | 'sourceApics' {
  if (kind === 'peace_corps') return 'sourcePeaceCorps';
  if (kind === 'apics') return 'sourceApics';
  return 'sourcePublished';
}

export function ClozeSetupView({ mode, onModeChange, onStart }: {
  mode: ClozeInputMode;
  onModeChange: (next: ClozeInputMode) => void;
  onStart: () => void;
}) {
  const t = useTranslations('cloze');
  return <div className="panel stack-large">
    <div className="stack">
      <p className="small muted">{t('mode')}</p>
      <div className="cloze-mode-switch" role="group" aria-label={t('mode')}>
        <button type="button" aria-pressed={mode === 'choice'} onClick={() => onModeChange('choice')}>{t('modeChoice')}</button>
        <button type="button" aria-pressed={mode === 'type'} onClick={() => onModeChange('type')}>{t('modeType')}</button>
      </div>
    </div>
    <div className="between cloze-setup-actions">
      <p className="small muted">{t('localNote')}</p>
      <Button type="button" onClick={onStart}>{t('start')}</Button>
    </div>
  </div>;
}

export function ClozeSummaryView({ summary, headingRef, onRestart }: {
  summary: ClozeSummary;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onRestart: () => void;
}) {
  const t = useTranslations('cloze');
  return <section className="panel stack-large">
    <h2 ref={headingRef} tabIndex={-1}>{t('complete')}</h2>
    <p>{t('score', { score: summary.passed, total: summary.total })}</p>
    <div><Button type="button" onClick={onRestart}>{t('restart')}</Button></div>
    <p className="small muted">{t('localNote')}</p>
    {summary.attributions.length > 0 && <footer className="small muted cloze-source-footer stack">
      <p><strong>{t('sourceLabel')}</strong></p>
      <ul className="divide">
        {summary.attributions.map((attr) => <li key={`${attr.kind}:${attr.sourceUrl ?? attr.label}`} className="between">
          <span>{t(attributionTitleKey(attr.kind))}</span>
          <div className="line">
            {attr.sourceUrl && <a className="text-link" href={attr.sourceUrl} target="_blank" rel="noopener noreferrer">{t('sourceLink')}</a>}
            {attr.licenseUrl && <a className="text-link" href={attr.licenseUrl} target="_blank" rel="noopener noreferrer">{attr.license}</a>}
          </div>
        </li>)}
      </ul>
    </footer>}
  </section>;
}
