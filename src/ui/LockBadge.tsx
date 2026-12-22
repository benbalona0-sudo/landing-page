import {LockIcon} from './icons';

export interface LockBadgeProps {
  label?: string;
  className?: string;
}

export function LockBadge({label = 'Lumo Plus', className = ''}: LockBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-gutter-xs min-h-[36px] px-gutter-md py-gutter-xs rounded-full bg-brand-indigo text-on-brand-indigo font-bold text-base leading-5 whitespace-nowrap shrink-0 ${className}`.trim()}
    >
      <LockIcon className="w-4 h-4 text-accent-lime shrink-0" />
      <span>{label}</span>
    </span>
  );
}
