export function ProgressBar({
  value,
  max,
  'aria-label': ariaLabel,
  className,
}: {
  value: number;
  max: number;
  'aria-label': string;
  className?: string;
}) {
  const safeMax = max > 0 ? max : 1;
  const clamped = Math.max(0, Math.min(value, safeMax));
  const ratio = clamped / safeMax;

  return (
    <span className={className ? `progress-bar ${className}` : 'progress-bar'}>
      <span
        className="progress-bar-fill"
        aria-hidden="true"
        style={{ transform: `scaleX(${ratio})` }}
      />
      <progress
        className="progress-bar-native"
        value={clamped}
        max={safeMax}
        aria-label={ariaLabel}
      />
    </span>
  );
}
