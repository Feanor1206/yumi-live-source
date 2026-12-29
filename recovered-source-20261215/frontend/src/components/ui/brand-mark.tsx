import { HibiscusIcon } from './icons';

export function BrandMark({ subtitle }: { subtitle: string }) {
  return (
    <>
      <span className="yumi-brand-row">
        <span className="yumi-brand-word">yumi.</span>
        <HibiscusIcon className="yumi-brand-flower" />
      </span>
      <span className="yumi-brand-sub">{subtitle}</span>
    </>
  );
}
