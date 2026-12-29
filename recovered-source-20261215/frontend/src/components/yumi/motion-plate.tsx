import Image from 'next/image';

type PlateProps = {
  src: string;
  width: number;
  height: number;
  className?: string;
  loading?: 'eager' | 'lazy';
};

// An SVG loaded as an image may see different motion preferences from the page.
// Let the page choose the animation and keep the image itself static.
export function MotionPlate({ src, width, height, className, loading = 'lazy' }: PlateProps) {
  return (
    <picture data-motion-plate="" style={{ display: 'contents' }}>
      <source style={{ display: 'none' }} media="(prefers-reduced-motion: no-preference) and (forced-colors: none)" srcSet={src + '#perform'} />
      <Image className={className} src={src} width={width} height={height}
        loading={loading} unoptimized alt="" aria-hidden="true" />
    </picture>
  );
}
