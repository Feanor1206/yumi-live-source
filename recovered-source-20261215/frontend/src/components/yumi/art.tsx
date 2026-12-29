import Image from 'next/image';
import type { ReactNode, Ref } from 'react';
import type { YumiPose } from '@/features/yumi/pet-state';
import { YUMI_POSE_ART_MAP } from './yumi-pose-art';

export type { YumiPose };

const motifs = {
  welcome: { background: 'lagoon', prop: 'flora', pose: 'wave' },
  journal: { background: 'study', prop: 'notes', pose: 'curious' },
  cards: { background: 'study', prop: 'cards', pose: 'wave' },
  trail: { background: 'atlas', prop: 'compass', pose: 'wave' },
  community: { background: 'study', prop: 'letter', pose: 'proud' },
  reward: { background: 'atlas', prop: 'stamp', pose: 'proud' },
} as const;

type Motif = keyof typeof motifs;
type Prop = (typeof motifs)[Motif]['prop'];
const directory = '/images/yumi-art/';

export function YumiBird({ pose, className, loading = 'lazy' }: {
  pose: YumiPose; className?: string; loading?: 'lazy' | 'eager';
}) {
  return <Image src={YUMI_POSE_ART_MAP[pose]} alt="" aria-hidden="true" data-layer="yumi" className={className}
    width={512} height={468} loading={loading} unoptimized />;
}

export function YumiProp({ prop, className, loading = 'lazy' }: {
  prop: Prop; className?: string; loading?: 'lazy' | 'eager';
}) {
  return <Image src={directory + prop + '.webp'} alt="" aria-hidden="true" width={prop === 'flora' ? 384 : 288} height={prop === 'flora' ? 256 : 192}
    className={className} data-layer="prop" data-yumi-prop={prop} loading={loading} unoptimized />;
}

export function YumiScene({ motif, className, beat, eager = false, poseOverride }: {
  motif: Motif; className?: string; beat?: string | number; eager?: boolean; poseOverride?: YumiPose;
}) {
  const { background, prop, pose } = motifs[motif];
  const activePose = poseOverride ?? pose;
  const loading = eager ? 'eager' : 'lazy';
  return <div className={className ? 'yumi-art ' + className : 'yumi-art'} aria-hidden="true" data-yumi-scene={motif} data-yumi-pose={activePose} data-beat={beat !== undefined}>
    <picture className="yumi-art-backdrop">
      {background === 'lagoon' && <source media="(max-width: 540px)" type="image/avif" srcSet={directory + 'lagoon-mobile.avif'} />}
      <Image src={directory + background + '.webp'} alt="" data-layer="background" fill unoptimized
        loading={loading} fetchPriority={eager ? 'high' : undefined} />
    </picture>
    <YumiBird pose={activePose} className="yumi-art-bird" loading={loading} />
    <YumiProp prop={prop} className="yumi-art-prop" loading={loading} key={beat ?? 'still'} />
  </div>;
}

export function YumiArtHeader({ title, detail, motif, beat, children, headingId, headingRef, poseOverride }: {
  title: string; detail?: string; motif: Motif; beat?: string | number;
  children?: ReactNode; headingId?: string; headingRef?: Ref<HTMLHeadingElement>; poseOverride?: YumiPose;
}) {
  return <header className="yumi-cover" data-cover={motif}>
    <div className="yumi-cover-copy">
      <h1 id={headingId} ref={headingRef} tabIndex={headingRef ? -1 : undefined}>{title}</h1>
      {detail && <p>{detail}</p>}
      {children}
    </div>
    <YumiScene motif={motif} beat={beat} eager poseOverride={poseOverride} />
  </header>;
}
