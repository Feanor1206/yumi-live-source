import type { Concept, DictionaryLanguage } from '@/features/study/hooks';
import { useLocale, useTranslations } from 'next-intl';
import styles from './dictionary-readings.module.css';

type Lang = Exclude<DictionaryLanguage, ''>;

function textKey(value: string) {
  // Keep Vietnamese tones distinct; e.g. cám and cảm are different spellings.
  return value.trim().normalize('NFC').toLowerCase();
}

function alternatives(concept: Concept, lang: Lang) {
  const entries = concept.expressions.filter((item) => item.lang === lang);
  const seen = new Set(entries.filter((item) => item.is_primary).map((item) => textKey(item.text)));
  const forms: string[] = [];
  for (const entry of entries) {
    const values = entry.is_primary ? entry.accepted_variants : [entry.text, ...entry.accepted_variants];
    for (const value of values) {
      const key = textKey(value);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      forms.push(value.trim());
    }
  }
  return forms;
}

export function DictionaryReadings({ concept, term }: { concept: Concept; term: string }) {
  const t = useTranslations('study');
  const common = useTranslations('common');
  const locale = useLocale();
  const groups = (['bi', 'vi'] as const).map((lang) => ({ lang, forms: alternatives(concept, lang) }))
    .filter(({ forms }) => forms.length > 0);
  const word = textKey(term);
  const showMatch = groups.some(({ forms }) => forms.some((form) => textKey(form) === word));
  return <>
    {locale === 'en' && concept.gloss_en && <p className={styles.gloss}>
      <span>{t('dictionaryEnglish')}</span> <span lang="en">{concept.gloss_en}</span>
    </p>}
    {groups.length > 0 && <details className={styles.variants} open={showMatch}>
      <summary>{t('dictionaryForms')}</summary>
      <dl>{groups.map(({ lang, forms }) => <div key={lang}>
        <dt>{common(lang)}</dt><dd lang={lang}>{forms.join(' · ')}</dd>
      </div>)}</dl>
    </details>}
  </>;
}
