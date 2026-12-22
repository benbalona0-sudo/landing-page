import type {HTMLAttributes, ReactNode} from 'react';

export type CardVariant = 'base' | 'outlined' | 'brand' | 'success' | 'error' | 'warning';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  children: ReactNode;
}

const variantClasses: Record<CardVariant, string> = {
  base: 'bg-card text-on-card border border-border-interactive/40',
  outlined: 'bg-card text-on-card border border-border-interactive',
  brand: 'bg-brand-indigo text-on-brand-indigo',
  success: 'bg-success-surface text-on-success-surface border border-success',
  error: 'bg-error-surface text-on-error-surface border border-error',
  warning: 'bg-card text-on-card border border-warning',
};

export function Card({
  variant = 'base',
  className = '',
  children,
  ...rest
}: CardProps) {
  return (
    <div
      className={`rounded-lg p-gutter-lg ${variantClasses[variant]} ${className}`.trim()}
      {...rest}
    >
      {children}
    </div>
  );
}
