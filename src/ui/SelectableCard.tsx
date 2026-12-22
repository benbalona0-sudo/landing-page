import type {ReactNode} from 'react';
import {CheckIcon, CloseIcon} from './icons';

export type SelectableCardMode = 'check' | 'radio' | 'correct' | 'wrong';

export interface SelectableCardProps {
  title: string;
  description?: string;
  leading?: ReactNode;
  badge?: ReactNode;
  selected?: boolean;
  disabled?: boolean;
  mode?: SelectableCardMode;
  feedbackLabel?: string;
  role?: 'radio' | 'checkbox' | 'button';
  onClick?: () => void;
  className?: string;
}

export function SelectableCard({
  title,
  description,
  leading,
  badge,
  selected = false,
  disabled = false,
  mode = 'check',
  feedbackLabel,
  role = 'radio',
  onClick,
  className = '',
}: SelectableCardProps) {
  const isCorrect = mode === 'correct';
  const isWrong = mode === 'wrong';

  const containerClasses = isCorrect
    ? 'bg-success-surface text-on-success-surface border-2 border-success'
    : isWrong
      ? 'bg-error-surface text-on-error-surface border-2 border-error'
      : disabled
        ? 'bg-card text-dim-text border border-border-interactive/50 opacity-60 cursor-not-allowed'
        : selected
          ? 'bg-card text-on-card border-2 border-accent-lime'
          : 'bg-card text-on-card border border-border-interactive hover:bg-brand-indigo/30 active:scale-[0.99]';

  const resolvedFeedbackLabel =
    feedbackLabel ?? (isCorrect ? 'Correct' : isWrong ? 'Pas tout à fait' : undefined);

  const renderIndicator = () => {
    if (isCorrect) {
      return (
        <span
          className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-success text-on-success shrink-0"
          aria-hidden="true"
        >
          <CheckIcon className="w-5 h-5" />
        </span>
      );
    }

    if (isWrong) {
      return (
        <span
          className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-error text-on-error shrink-0"
          aria-hidden="true"
        >
          <CloseIcon className="w-5 h-5" />
        </span>
      );
    }

    if (mode === 'radio') {
      return (
        <span
          className={[
            'inline-flex items-center justify-center w-6 h-6 rounded-full border-2 shrink-0',
            selected ? 'border-accent-lime' : 'border-border-interactive',
          ].join(' ')}
          aria-hidden="true"
        >
          {selected && <span className="w-3 h-3 rounded-full bg-accent-lime" />}
        </span>
      );
    }

    if (selected) {
      return (
        <span
          className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent-lime text-on-accent-lime shrink-0"
          aria-hidden="true"
        >
          <CheckIcon className="w-4 h-4" />
        </span>
      );
    }

    return (
      <span
        className={[
          'inline-flex items-center justify-center w-7 h-7 rounded-full border-2 shrink-0',
          disabled ? 'border-border-interactive/50' : 'border-border-interactive',
        ].join(' ')}
        aria-hidden="true"
      />
    );
  };

  return (
    <button
      type="button"
      role={role}
      aria-checked={role === 'button' ? undefined : selected}
      aria-pressed={role === 'button' ? selected : undefined}
      disabled={disabled}
      onClick={disabled ? undefined : onClick}
      className={[
        'w-full min-h-[56px] p-gutter-lg rounded-lg flex items-center gap-gutter-md text-left transition-[transform,background-color,border-color] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime',
        containerClasses,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {leading && <span className="shrink-0">{leading}</span>}

      <div className="flex-1 min-w-0 flex flex-col gap-gutter-xs">
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <span className="font-semibold text-base leading-6">{title}</span>
          {badge}
        </div>
        {description && (
          <span
            className={[
              'text-base leading-6',
              disabled ? 'text-dim-text' : 'text-dim-text',
            ].join(' ')}
          >
            {description}
          </span>
        )}
        {resolvedFeedbackLabel && (
          <span
            className={[
              'inline-flex items-center gap-gutter-xs font-bold text-base leading-5',
              isCorrect ? 'text-success' : 'text-error',
            ].join(' ')}
          >
            {isCorrect ? (
              <CheckIcon className="w-4 h-4 shrink-0" />
            ) : (
              <CloseIcon className="w-4 h-4 shrink-0" />
            )}
            <span>{resolvedFeedbackLabel}</span>
          </span>
        )}
      </div>

      {renderIndicator()}
    </button>
  );
}
