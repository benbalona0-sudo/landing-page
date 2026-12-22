import {useEffect, type ReactNode} from 'react';
import {CheckIcon, CloseIcon} from './icons';

export type BottomSheetTone = 'default' | 'success' | 'error';

export interface BottomSheetProps {
  open: boolean;
  onClose?: () => void;
  title: string;
  tone?: BottomSheetTone;
  statusLabel?: string;
  inline?: boolean;
  children: ReactNode;
  className?: string;
}

const sheetToneClasses: Record<BottomSheetTone, string> = {
  default: 'bg-card text-on-card border-t border-border-interactive/50',
  success: 'bg-success-surface text-on-success-surface border-t-2 border-success',
  error: 'bg-error-surface text-on-error-surface border-t-2 border-error',
};

export function BottomSheet({
  open,
  onClose,
  title,
  tone = 'default',
  statusLabel,
  inline = false,
  children,
  className = '',
}: BottomSheetProps) {
  useEffect(() => {
    if (!open || inline || !onClose) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, inline, onClose]);

  if (!open) {
    return null;
  }

  const resolvedStatus =
    statusLabel ?? (tone === 'success' ? 'Correct' : tone === 'error' ? 'Pas tout à fait' : undefined);

  const panel = (
    <div
      role={inline ? 'region' : 'dialog'}
      aria-modal={inline ? undefined : true}
      aria-label={title}
      className={[
        'w-full max-w-md mx-auto rounded-t-xl p-gutter-xl flex flex-col gap-gutter-lg',
        inline ? 'rounded-xl border border-border-interactive/40' : 'shadow-2xl animate-lumo-sheet',
        sheetToneClasses[tone],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="flex justify-center" aria-hidden="true">
        <span className="w-10 h-1.5 rounded-full bg-border-interactive/60" />
      </div>

      <div className="flex items-start justify-between gap-gutter-md">
        <div className="flex items-start gap-gutter-md min-w-0">
          {tone === 'success' && (
            <span
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-success text-on-success shrink-0"
              aria-hidden="true"
            >
              <CheckIcon className="w-6 h-6" />
            </span>
          )}
          {tone === 'error' && (
            <span
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-error text-on-error shrink-0"
              aria-hidden="true"
            >
              <CloseIcon className="w-6 h-6" />
            </span>
          )}
          <div className="flex flex-col gap-gutter-xs min-w-0">
            {resolvedStatus && (
              <span
                className={[
                  'font-bold text-base leading-5',
                  tone === 'success' ? 'text-success' : 'text-error',
                ].join(' ')}
              >
                {resolvedStatus}
              </span>
            )}
            <h2 className="text-xl font-bold leading-7">{title}</h2>
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="inline-flex items-center justify-center min-w-[48px] min-h-[48px] -mt-2 -mr-2 rounded-lg text-on-card hover:bg-surface/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime shrink-0"
          >
            <CloseIcon className="w-6 h-6" />
          </button>
        )}
      </div>

      <div className="flex flex-col gap-gutter-lg text-base leading-6">{children}</div>
    </div>
  );

  if (inline) {
    return panel;
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end">
      <div
        className="absolute inset-0 bg-code-surface/70 backdrop-blur-sm transition-opacity duration-200"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full">{panel}</div>
    </div>
  );
}
