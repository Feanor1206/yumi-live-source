import Image from 'next/image';
import type { ReactNode, Ref } from 'react';
import styles from './notebook-prints.module.css';

type Cover = 'pressed' | 'return' | 'revision';

export function NotebookPrint({ scene }: { scene: Cover | 'lexicon' | 'trail' }) {
  return (
    <Image data-notebook-print={scene} className={styles.print}
      src={'/images/yumi-atlas/notebook-' + scene + '.svg'} width={288} height={176}
      alt="" aria-hidden="true" unoptimized />
  );
}

export function NotebookHeading({ title, detail, scene, headingRef, children }: {
  title: string;
  detail: string;
  scene: Cover;
  headingRef?: Ref<HTMLHeadingElement>;
  children?: ReactNode;
}) {
  return (
    <header className={styles.heading}>
      <h1 ref={headingRef} tabIndex={headingRef ? -1 : undefined}>{title}</h1>
      <NotebookPrint scene={scene} />
      <p>{detail}</p>
      {children && <div className={styles.actions}>{children}</div>}
    </header>
  );
}
