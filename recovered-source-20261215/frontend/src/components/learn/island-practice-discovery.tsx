import Image from 'next/image';
import { MotionPlate } from '@/components/yumi/motion-plate';
import { useId } from 'react';
import { Link } from '@/i18n/navigation';
import styles from './island-practice-discovery.module.css';

type PracticeIsland = Readonly<{
  slug: string;
  title: string;
  subtitle: string;
  href: string;
  asset: string;
}>;

export function IslandPracticeDiscovery({ islands, locale }: {
  islands: readonly PracticeIsland[];
  locale: string;
}) {
  const headingId = useId();
  if (islands.length === 0) return null;
  const vi = locale === 'vi';

  return (
    <section data-mobile-practice-islands className={styles.discovery} aria-labelledby={headingId}>
      <header className={styles.header}>
        <div>
          <p className={styles.kicker}>{vi ? 'Không tính vào tiến độ khóa học' : 'Separate from course progress'}</p>
          <h2 id={headingId} className="yumi-section-title">{vi ? 'Tự luyện theo chủ đề' : 'Free practice by topic'}</h2>
        </div>
        <p className={styles.hint}>{vi ? 'Bạn có thể ghé đảo bất kỳ. Học ở đây không mở khóa bài trong lộ trình.' : 'Visit any island. These activities do not unlock lessons in your course.'}</p>
      </header>
      <div className={styles.routes}>
        {islands.map(({ slug, title, subtitle, href, asset }) => {
          const labelId = headingId + '-' + slug;
          const descriptionId = labelId + '-description';
          return (
            <Link key={slug} href={href} prefetch={false} className={styles.route}
              aria-labelledby={labelId} aria-describedby={descriptionId}>
              <span className={styles.plate}>
                <MotionPlate src={`/images/yumi-atlas/${slug}.svg`} width={720} height={420} />
              </span>
              <span className={styles.copy}>
                <Image className={styles.stamp} src={asset} width={30} height={30} unoptimized alt="" />
                <span>
                  <span id={labelId} className={styles.name}>{title}</span>
                  <span id={descriptionId} className={styles.detail}>{subtitle}</span>
                </span>
                <span className={styles.arrow} aria-hidden="true">↗</span>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
