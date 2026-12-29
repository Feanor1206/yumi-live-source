'use client';

import { useTranslations } from 'next-intl';
import { errorKeyFor } from '@/features/errors';
import { Button } from './ui/button';

export type LoadingVariant = 'default' | 'cards' | 'dashboard' | 'list';

function SkeletonBlocks({ variant }: { variant: LoadingVariant }) {
  if (variant === 'dashboard') {
    return (
      <div className="yumi-skeleton-dashboard" aria-hidden="true">
        <div className="yumi-skeleton-hero panel">
          <span className="yumi-skeleton-block yumi-skeleton-title-lg" />
          <span className="yumi-skeleton-block yumi-skeleton-line-md" />
          <div className="yumi-skeleton-pills">
            <span className="yumi-skeleton-block yumi-skeleton-pill" />
            <span className="yumi-skeleton-block yumi-skeleton-pill-sm" />
          </div>
        </div>
        <div className="yumi-skeleton-dash-grid">
          <div className="yumi-skeleton-dash-main">
            <div className="panel stack">
              <div className="between">
                <span className="yumi-skeleton-block yumi-skeleton-title" />
                <span className="yumi-skeleton-block yumi-skeleton-pill-sm" />
              </div>
              <span className="yumi-skeleton-block yumi-skeleton-map" />
            </div>
            <div className="yumi-skeleton-dash-row">
              <div className="panel stack">
                <span className="yumi-skeleton-block yumi-skeleton-title" />
                <span className="yumi-skeleton-block yumi-skeleton-line" />
                <span className="yumi-skeleton-block yumi-skeleton-pill-sm" />
              </div>
              <div className="panel stack">
                <span className="yumi-skeleton-block yumi-skeleton-title" />
                <span className="yumi-skeleton-block yumi-skeleton-line" />
                <span className="yumi-skeleton-block yumi-skeleton-line-sm" />
              </div>
            </div>
          </div>
          <div className="yumi-skeleton-dash-side">
            <div className="panel stack">
              <span className="yumi-skeleton-block yumi-skeleton-title" />
              <span className="yumi-skeleton-block yumi-skeleton-line" />
              <span className="yumi-skeleton-block yumi-skeleton-line-md" />
            </div>
            <div className="panel stack">
              <span className="yumi-skeleton-block yumi-skeleton-title" />
              <span className="yumi-skeleton-block yumi-skeleton-line-md" />
              <span className="yumi-skeleton-block yumi-skeleton-pill-sm" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'cards') {
    return (
      <div className="yumi-skeleton-cards" aria-hidden="true">
        {[0, 1, 2].map((index) => (
          <div key={index} className="panel stack">
            <div className="line">
              <span className="yumi-skeleton-block yumi-skeleton-avatar" />
              <div className="yumi-skeleton-card-head">
                <span className="yumi-skeleton-block yumi-skeleton-title" />
                <span className="yumi-skeleton-block yumi-skeleton-line-sm" />
              </div>
            </div>
            <span className="yumi-skeleton-block yumi-skeleton-bar" />
            <span className="yumi-skeleton-block yumi-skeleton-pill-sm" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'list') {
    return (
      <div className="panel yumi-skeleton-list" aria-hidden="true">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="yumi-skeleton-row">
            <div className="yumi-skeleton-row-copy">
              <span className="yumi-skeleton-block yumi-skeleton-line-md" />
              <span className="yumi-skeleton-block yumi-skeleton-line-sm" />
            </div>
            <span className="yumi-skeleton-block yumi-skeleton-pill-sm" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="panel yumi-skeleton-card stack" aria-hidden="true">
      <span className="yumi-skeleton-block yumi-skeleton-title" />
      <span className="yumi-skeleton-block yumi-skeleton-line" />
      <span className="yumi-skeleton-block yumi-skeleton-line-md" />
      <span className="yumi-skeleton-block yumi-skeleton-pill-sm" />
    </div>
  );
}

export function Loading({ variant = 'default' }: { variant?: LoadingVariant }) {
  const t = useTranslations('common');
  return (
    <div role="status" aria-busy="true" className={`yumi-skeleton yumi-skeleton-${variant}`}>
      <span className="sr-only">{t('loading')}</span>
      <SkeletonBlocks variant={variant} />
    </div>
  );
}

function ApiErrorMessage({ error }: { error: unknown }) {
  const errors = useTranslations('errors');
  return <p>{errors(errorKeyFor(error))}</p>;
}

export function LoadError({ error, retry }: { error?: unknown; retry?: () => void }) {
  const t = useTranslations('common');
  return (
    <div role="alert" className="alert stack">
      {error !== undefined ? <ApiErrorMessage error={error} /> : <p>{t('error')}</p>}
      {retry && <div><Button variant="secondary" onClick={retry}>{t('retry')}</Button></div>}
    </div>
  );
}
