import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CheckIcon,
  CloseIcon,
  InfoIcon,
} from './icons';

export type ToastTone = 'info' | 'success' | 'error' | 'warning';

export interface ToastProps {
  tone?: ToastTone;
  label?: string;
  title: string;
  message?: string;
  onDismiss?: () => void;
  className?: string;
}

const toastToneConfig: Record<
  ToastTone,
  {
    container: string;
    iconWrap: string;
    labelText: string;
    defaultLabel: string;
    role: 'alert' | 'status';
  }
> = {
  info: {
    container: 'bg-brand-indigo text-on-brand-indigo border border-border-interactive/60',
    iconWrap: 'bg-surface text-accent-lime',
    labelText: 'text-accent-lime',
    defaultLabel: 'Info',
    role: 'status',
  },
  success: {
    container: 'bg-success-surface text-on-success-surface border border-success',
    iconWrap: 'bg-success text-on-success',
    labelText: 'text-success',
    defaultLabel: 'Correct',
    role: 'status',
  },
  error: {
    container: 'bg-error-surface text-on-error-surface border border-error',
    iconWrap: 'bg-error text-on-error',
    labelText: 'text-error',
    defaultLabel: 'Erreur',
    role: 'alert',
  },
  warning: {
    container: 'bg-card text-on-card border border-warning',
    iconWrap: 'bg-warning text-on-warning',
    labelText: 'text-warning',
    defaultLabel: 'Attention',
    role: 'alert',
  },
};

function ToastIcon({tone}: {tone: ToastTone}) {
  switch (tone) {
    case 'success':
      return <CheckIcon className="w-5 h-5" />;
    case 'error':
      return <AlertCircleIcon className="w-5 h-5" />;
    case 'warning':
      return <AlertTriangleIcon className="w-5 h-5" />;
    case 'info':
    default:
      return <InfoIcon className="w-5 h-5" />;
  }
}

export function Toast({
  tone = 'info',
  label,
  title,
  message,
  onDismiss,
  className = '',
}: ToastProps) {
  const config = toastToneConfig[tone];
  const resolvedLabel = label ?? config.defaultLabel;

  return (
    <div
      role={config.role}
      className={[
        'w-full rounded-lg p-gutter-lg flex items-start gap-gutter-md',
        config.container,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span
        className={`inline-flex items-center justify-center w-9 h-9 rounded-full shrink-0 ${config.iconWrap}`}
        aria-hidden="true"
      >
        <ToastIcon tone={tone} />
      </span>

      <div className="flex-1 min-w-0 flex flex-col gap-gutter-xs">
        <span className={`font-bold text-base leading-5 ${config.labelText}`}>
          {resolvedLabel}
        </span>
        <p className="font-semibold text-base leading-6">{title}</p>
        {message && <p className="text-base leading-6 text-dim-text">{message}</p>}
      </div>

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Fermer la notification"
          className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] -mt-1 -mr-1 rounded-lg text-on-surface hover:bg-surface/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime shrink-0"
        >
          <CloseIcon className="w-5 h-5" />
        </button>
      )}
    </div>
  );
}
