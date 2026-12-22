import type {ButtonHTMLAttributes, ReactNode} from 'react';

export type ChipVariant = 'default' | 'accent' | 'brand' | 'success' | 'error' | 'warning';

export interface ChipProps {
  variant?: ChipVariant;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
  onClick?: ButtonHTMLAttributes<HTMLButtonElement>['onClick'];
  selected?: boolean;
  ariaLabel?: string;
}

const chipVariants: Record<ChipVariant, string> = {
  default: 'bg-surface text-on-surface border border-border-interactive',
  accent: 'bg-surface text-accent-text border border-border-interactive',
  brand: 'bg-brand-indigo text-on-brand-indigo border border-brand-indigo',
  success: 'bg-success-surface text-success border border-success',
  error: 'bg-error-surface text-error border border-error',
  warning: 'bg-surface text-warning border border-warning',
};

export function Chip({
  variant = 'default',
  icon,
  children,
  className = '',
  onClick,
  selected,
  ariaLabel,
}: ChipProps) {
  const baseClass = [
    'inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full font-semibold text-base leading-5 tabular-nums whitespace-nowrap shrink-0',
    selected
      ? 'bg-brand-indigo text-on-brand-indigo border-2 border-accent-lime'
      : chipVariants[variant],
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={selected}
        aria-label={ariaLabel}
        className={`${baseClass} min-h-[44px] transition-colors duration-120 ease-out hover:brightness-110 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime`}
      >
        {icon}
        <span>{children}</span>
      </button>
    );
  }

  return (
    <span className={`${baseClass} min-h-[36px]`} aria-label={ariaLabel}>
      {icon}
      <span>{children}</span>
    </span>
  );
}
