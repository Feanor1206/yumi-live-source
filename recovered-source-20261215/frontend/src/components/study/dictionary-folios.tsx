import { useId } from 'react';
import { ArrowRightIcon } from '@/components/ui/icons';
import styles from './dictionary-folios.module.css';

// Only the four starter words have illustrations. Give other entries a neutral mark
// so readers don’t mistake a decorative icon for a translation.
function FolioIllustration({ term }: { term: string }) {
  const dots = useId();
  const ink = 'currentColor';
  const paper = 'var(--folio-paper)';
  return <svg className={styles.print} viewBox="0 0 120 96" fill="none" aria-hidden="true" focusable="false">
    <defs><pattern id={dots} width="3.4" height="3.4" patternUnits="userSpaceOnUse">
      <circle cx=".85" cy=".85" r=".72" fill={ink} />
    </pattern></defs>
    <circle cx="68" cy="49" r="39" fill={`url(#${dots})`} opacity=".42" />
    {term === 'halo' ? <>
      <path d="M68 36c18 0 32 9 32 22 0 7-4 13-12 17l3 12-17-9c-20 2-36-7-36-20s13-22 30-22Z" fill={paper} stroke={ink} strokeWidth="2.4" />
      <path d="M44 15c20 0 36 11 36 25S64 65 44 65l-6-.4-18 12 4-18C14 54 9 47 9 40c0-14 15-25 35-25Z" fill={ink} />
      {[30, 44, 58].map(x => <circle key={x} cx={x} cy="40" r="3" fill={paper} />)}
      <path d="m85 50 7 2m-11 4 13 3m-16 3 12 3" stroke={ink} strokeWidth="1.5" />
    </> : term === 'tankyu tumas' ? <>
      <path d="M62 63C58 81 43 88 22 85c7-13 20-25 37-25m5 3c12-8 26-6 39 1-13 9-25 11-39 4" fill={ink} />
      <path d="m31 81 22-13m22-3 18-1" stroke={paper} strokeWidth="1.5" />
      <g transform="translate(60 46)">
        {[0, 72, 144, 216, 288].map(a => <g key={a} transform={`rotate(${a})`}>
          <path d="M0 4c-11-3-22-15-18-27 1-5 6-9 10-6 2-8 9-8 14-2 7 8 6 22-6 35Z" fill={paper} stroke={ink} strokeWidth="1.8" />
          <path d="M-10-23c1 10 4 17 10 25m-4-26c3 8 3 14 3 19" stroke={ink} strokeWidth="1.15" />
        </g>)}
        <circle r="5" fill={ink} /><path d="M0 0 18-18" stroke={ink} strokeWidth="2.5" />
        <circle cx="18" cy="-18" r="3.7" fill={ink} />
      </g>
    </> : term === 'wota' ? <>
      <path d="M62 8c-5 17-26 35-26 51a25 25 0 0 0 50 0c0-16-16-31-24-51Z" fill={ink} />
      <path d="M59 26c-1 8-15 23-16 33m3 8c2 5 5 8 10 9" stroke={paper} strokeWidth="2.4" strokeLinecap="round" />
      <g stroke={ink} strokeWidth="1.8" strokeLinecap="round">
        <path d="M24 61c-13 3-18 8-12 12 5 4 14 6 23 7m57-15c11 3 15 6 12 10-3 4-10 6-21 8" />
        <path d="M18 83c16 7 45 10 69 4m9-2 7-3" />
      </g>
    </> : term === 'kakae' ? <>
      <path d="M73 39c-2-14 6-27 23-32-1 18-7 29-23 32Z" fill={ink} />
      <path d="M74 38 90 17" stroke={paper} strokeWidth="1.6" />
      <path d="M19 52c-1 19 15 35 38 36 21 0 36-15 39-36Z" fill={ink} />
      <ellipse cx="58" cy="50" rx="39" ry="14" fill={paper} stroke={ink} strokeWidth="2.5" transform="rotate(-4 58 50)" />
      <ellipse cx="58" cy="51" rx="31" ry="8" fill={`url(#${dots})`} transform="rotate(-4 58 51)" />
      <path d="m29 64 6 10m2-8 7 14m1-13 5 15m3-14 3 15m4-15 1 15m6-16-1 14m8-16-3 13m9-14-4 10" stroke={paper} strokeWidth="1.2" />
    </> : <path d="M31 18h56v60H31z M41 33h36m-36 12h26m-26 12h30" stroke={ink} strokeWidth="2.3" />}
  </svg>;
}

export function DictionaryFolios({ terms, label, onLookUp }: {
  terms: readonly string[]; label: string; onLookUp: (term: string) => void;
}) {
  return <div className={'panel stack dictionary-starters ' + styles.guide}>
    <p className="small muted">{label}</p>
    <div className={styles.strip} role="group" aria-label={label}>
      {terms.map((term, index) => <button key={term} className={styles.folio} type="button" lang="bi"
        data-term={term} onClick={() => onLookUp(term)}>
        <span className={styles.serial} aria-hidden="true">{String(index + 1).padStart(2, '0')} / BI</span>
        <FolioIllustration term={term} />
        <span className={styles.footer}><strong>{term}</strong><ArrowRightIcon aria-hidden="true" /></span>
      </button>)}
    </div>
  </div>;
}
