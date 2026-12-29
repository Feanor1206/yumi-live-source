import styles from './study-heading.module.css';

export function StudyHeading({ title, detail, id }: { title: string; detail?: string; id?: string }) {
  return <header className={styles.heading} data-study-heading>
    <div className={styles.line}>
      <h1 id={id}>{title}</h1>
      <span className={styles.pair} aria-hidden="true">BI<span>↔</span>VI</span>
    </div>
    {detail && <p>{detail}</p>}
  </header>;
}
