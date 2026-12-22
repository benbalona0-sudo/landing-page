import type {ReactNode} from 'react';
import {Card} from './Card';
import {LightbulbIcon} from './icons';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className = '',
}: EmptyStateProps) {
  return (
    <Card
      variant="outlined"
      className={`flex flex-col items-center text-center gap-gutter-lg py-gutter-xl ${className}`.trim()}
    >
      <div className="inline-flex items-center justify-center w-14 h-14 rounded-lg bg-brand-indigo text-accent-lime shrink-0">
        {icon ?? <LightbulbIcon className="w-7 h-7" />}
      </div>
      <div className="flex flex-col gap-gutter-sm">
        <h3 className="text-lg font-bold text-on-card leading-7">{title}</h3>
        <p className="text-base text-dim-text leading-6">{description}</p>
      </div>
      {action && <div className="w-full">{action}</div>}
    </Card>
  );
}
