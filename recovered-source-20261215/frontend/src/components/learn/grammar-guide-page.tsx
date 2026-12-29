'use client';

import Image from 'next/image';
import { useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { playChime } from '@/features/audio/tactile-chimes';
import {
  filterGrammarPatterns,
  grammarPatterns,
  type GrammarCategory,
  type GrammarPattern,
  type GrammarPracticeLinkKind,
} from '@/features/learn/grammar-guide';
import { useClipAudio } from '@/features/speech/use-clip-audio';
import { buildGlossIndex } from '@/features/study/gloss-index';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/routing';
import { GlossableText } from '@/components/study/glossable-text';
import { ClipAudioControls, type ClipAudioController } from '@/components/ui/clip-audio-controls';
import { ArrowRightIcon, CheckIcon } from '@/components/ui/icons';
import type { GlossIndex } from '@/features/study/gloss-index';

type CategoryFilter = 'all' | GrammarCategory;

const categoryLabelKey: Record<GrammarCategory, 'filterParticles' | 'filterPronouns' | 'filterCompounds'> = {
  particles: 'filterParticles',
  pronouns: 'filterPronouns',
  compounds: 'filterCompounds',
};

const practiceMeta: Record<GrammarPracticeLinkKind, {
  href: string;
  labelKey: 'practiceBuilder' | 'practiceCloze' | 'practiceCompounds';
}> = {
  builder: { href: '/play/builder', labelKey: 'practiceBuilder' },
  cloze: { href: '/play/cloze', labelKey: 'practiceCloze' },
  compounds: { href: '/play/compounds', labelKey: 'practiceCompounds' },
};

function GrammarPatternCard({
  pattern,
  locale,
  clipAudio,
  glossIndex,
}: {
  pattern: GrammarPattern;
  locale: AppLocale;
  clipAudio: ClipAudioController;
  glossIndex: GlossIndex;
}) {
  const t = useTranslations('grammar');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const solved = selectedId === pattern.check.correctId;

  function chooseOption(optionId: string) {
    setSelectedId(optionId);
    if (optionId === pattern.check.correctId) {
      playChime('correct');
    } else {
      playChime('incorrect');
    }
  }

  return (
    <article id={pattern.id} className="panel grammar-card">
      <header className="grammar-card-head">
        <div className="grammar-card-pills">
          <span className="chip">{t(categoryLabelKey[pattern.category])}</span>
          <span className="grammar-token-chip" lang="bi">{pattern.token}</span>
        </div>
        <h2 className="grammar-card-title">{pattern.title[locale]}</h2>
        <p className="grammar-rule">{pattern.summary[locale]}</p>
      </header>

      <div className="grammar-bridge">
        <p className="grammar-bridge-label">
          <Image src="/images/yumi-atlas/editorial-bridge.svg" className="grammar-bridge-icon"
            width={92} height={44} alt="" aria-hidden="true" unoptimized />
          <span>{t('viBridgeLabel')}</span>
        </p>
        <p className="grammar-bridge-text">{pattern.vietnameseBridge[locale]}</p>
      </div>

      <div className="grammar-examples-block">
        <h3 className="grammar-subhead">{t('examplesLabel')}</h3>
        <ul className="grammar-examples-list">
          {pattern.examples.map((example) => (
            <li key={example.id} className="grammar-example-row">
              <div className="grammar-example-copy">
                <p className="grammar-example-bi">
                  <GlossableText text={example.bislama} lang="bi" index={glossIndex} />
                </p>
                <p className="grammar-example-meaning">{example.meaning[locale]}</p>
                {example.note && <p className="grammar-example-note small muted">{example.note[locale]}</p>}
              </div>
              {example.audioUrl && (
                <ClipAudioControls
                  url={example.audioUrl}
                  label={example.bislama}
                  compact
                  controller={clipAudio}
                  className="grammar-example-audio"
                />
              )}
            </li>
          ))}
        </ul>
      </div>

      <div className="grammar-check" aria-labelledby={`check-heading-${pattern.id}`}>
        <h3 id={`check-heading-${pattern.id}`} className="grammar-subhead">{t('quickCheckLabel')}</h3>
        <p className="grammar-check-prompt">{pattern.check.prompt[locale]}</p>
        <div className="grammar-check-options">
          {pattern.check.options.map((option) => {
            const isPicked = selectedId === option.id;
            const isCorrectChoice = option.id === pattern.check.correctId;
            const state = isPicked
              ? (isCorrectChoice ? 'correct' : 'incorrect')
              : (solved && isCorrectChoice ? 'correct' : undefined);

            return (
              <button
                key={option.id}
                type="button"
                className="choice grammar-check-option"
                data-state={state}
                aria-pressed={isPicked}
                onClick={() => chooseOption(option.id)}
              >
                <span className="grammar-check-label" lang={option.lang}>{option.label[locale]}</span>
                {state === 'correct' && <CheckIcon className="grammar-check-icon" />}
              </button>
            );
          })}
        </div>
        <div aria-live="polite">
          {selectedId !== null && (
            <p
              className="grammar-check-feedback"
              data-verdict={solved ? 'correct' : 'incorrect'}
            >
              {solved ? `${t('checkCorrect')} ${pattern.check.explanation[locale]}` : t('checkRetry')}
            </p>
          )}
        </div>
      </div>

      <footer className="grammar-card-foot">
        <div className="grammar-practice-links">
          {pattern.practiceLinks.map((kind) => {
            const meta = practiceMeta[kind];
            return (
              <Link
                key={kind}
                href={meta.href}
                prefetch={false}
                className="grammar-practice-link"
              >
                <span>{t(meta.labelKey)}</span>
                <ArrowRightIcon className="grammar-link-arrow" />
              </Link>
            );
          })}
        </div>
        <p className="grammar-sources small muted">
          <span className="grammar-sources-label">{t('sourceLabel')}:</span>{' '}
          {pattern.sources.map((source, idx) => (
            <span key={source.label.en}>
              {idx > 0 && ' · '}
              {source.url ? (
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-link"
                >
                  {source.label[locale]}
                </a>
              ) : (
                source.label[locale]
              )}
            </span>
          ))}
        </p>
      </footer>
    </article>
  );
}

export function GrammarGuidePage() {
  const t = useTranslations('grammar');
  const locale: AppLocale = useLocale() === 'en' ? 'en' : 'vi';
  const [category, setCategory] = useState<CategoryFilter>('all');
  const clipAudio = useClipAudio();
  const glossIndex = useMemo(() => buildGlossIndex({ lang: 'bi' }), []);
  const patterns = useMemo(() => filterGrammarPatterns(category), [category]);

  const filters: readonly { id: CategoryFilter; label: string; count: number }[] = [
    { id: 'all', label: t('filterAll'), count: grammarPatterns.length },
    { id: 'particles', label: t('filterParticles'), count: filterGrammarPatterns('particles').length },
    { id: 'pronouns', label: t('filterPronouns'), count: filterGrammarPatterns('pronouns').length },
    { id: 'compounds', label: t('filterCompounds'), count: filterGrammarPatterns('compounds').length },
  ];

  return (
    <section className="grammar-page stack-large" aria-labelledby="grammar-page-heading">
      <header className="grammar-cover">
        <h1 id="grammar-page-heading">{t('title')}</h1>
        <p>{t('subtitle')}</p>
        <Image src="/images/yumi-atlas/editorial-assembly.svg" className="grammar-cover-print"
          width={420} height={210} alt="" aria-hidden="true" loading="eager" unoptimized />
      </header>

      <div className="grammar-filters" role="group" aria-label={t('title')}>
        {filters.map((item) => {
          const active = category === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={active ? 'grammar-filter-pill grammar-filter-active' : 'grammar-filter-pill'}
              aria-pressed={active}
              onClick={() => {
                clipAudio.stop();
                setCategory(item.id);
              }}
            >
              <span>{item.label}</span>
              <span className="grammar-filter-count mono-value">{item.count}</span>
            </button>
          );
        })}
      </div>

      <div className="grammar-grid">
        {patterns.map((pattern) => (
          <GrammarPatternCard
            key={pattern.id}
            pattern={pattern}
            locale={locale}
            clipAudio={clipAudio}
            glossIndex={glossIndex}
          />
        ))}
      </div>
    </section>
  );
}
