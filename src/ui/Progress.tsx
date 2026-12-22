export interface ProgressBarProps {
  value: number;
  max?: number;
  label?: string;
  showValue?: boolean;
  className?: string;
}

export function ProgressBar({
  value,
  max = 100,
  label,
  showValue = false,
  className = '',
}: ProgressBarProps) {
  const safeMax = max <= 0 ? 100 : max;
  const clamped = Math.max(0, Math.min(value, safeMax));
  const percent = Math.round((clamped / safeMax) * 100);

  return (
    <div className={`w-full flex flex-col gap-gutter-xs ${className}`.trim()}>
      {(label || showValue) && (
        <div className="flex items-center justify-between gap-gutter-md text-base">
          <span className="text-on-card font-medium">{label}</span>
          {showValue && (
            <span className="text-accent-text font-semibold tabular-nums shrink-0">
              {percent} %
            </span>
          )}
        </div>
      )}
      <div
        className="w-full h-3 rounded-full bg-surface border border-border-interactive/40 overflow-hidden"
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-label={label ?? `Progression : ${percent} %`}
      >
        <div
          className="h-full rounded-full bg-accent-lime transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{width: `${percent}%`}}
        />
      </div>
    </div>
  );
}

export interface ProgressRingProps {
  value: number;
  max: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  ariaLabel?: string;
  className?: string;
}

export function ProgressRing({
  value,
  max,
  size = 72,
  strokeWidth = 6,
  label,
  ariaLabel,
  className = '',
}: ProgressRingProps) {
  const safeMax = max <= 0 ? 1 : max;
  const clamped = Math.max(0, Math.min(value, safeMax));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / safeMax);
  const center = size / 2;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`.trim()}
      style={{width: size, height: size}}
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-label={ariaLabel ?? `${clamped} sur ${safeMax}`}
    >
      <svg className="-rotate-90" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeOpacity={0.25}
          strokeWidth={strokeWidth}
          className="text-brand-muted"
        />
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="text-accent-lime transition-[stroke-dashoffset] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        />
      </svg>
      <span className="absolute font-bold text-base text-on-brand-indigo tabular-nums whitespace-nowrap">
        {label ?? `${clamped}/${safeMax}`}
      </span>
    </div>
  );
}
