import type {ButtonHTMLAttributes, ReactNode} from 'react';
import {SpinnerIcon} from './icons';

export interface PrimaryButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  loadingLabel?: string;
  pressed?: boolean;
  fullWidth?: boolean;
  icon?: ReactNode;
}

export function PrimaryButton({
  loading = false,
  loadingLabel = 'Vérification…',
  pressed = false,
  fullWidth = true,
  disabled = false,
  icon,
  children,
  className = '',
  type = 'button',
  ...rest
}: PrimaryButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      aria-pressed={pressed || undefined}
      className={[
        'inline-flex items-center justify-center gap-gutter-sm min-h-[56px] px-gutter-xl py-gutter-sm rounded-lg font-bold text-base leading-5 tracking-[0.1px] text-center whitespace-normal transition-[transform,filter,background-color] duration-120 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-surface',
        fullWidth ? 'w-full' : '',
        pressed
          ? 'bg-accent-lime text-on-accent-lime brightness-90 scale-[0.98]'
          : loading
            ? 'bg-accent-lime text-on-accent-lime opacity-90 cursor-wait'
            : disabled
              ? 'bg-card text-dim-text border border-border-interactive cursor-not-allowed opacity-70'
              : 'bg-accent-lime text-on-accent-lime hover:brightness-95 active:brightness-90 active:scale-[0.98]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {loading ? (
        <>
          <SpinnerIcon className="w-5 h-5 animate-spin shrink-0" />
          <span>{loadingLabel}</span>
        </>
      ) : (
        <>
          {icon}
          <span>{children}</span>
        </>
      )}
    </button>
  );
}

export interface SecondaryButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  loadingLabel?: string;
  pressed?: boolean;
  fullWidth?: boolean;
  icon?: ReactNode;
}

export function SecondaryButton({
  loading = false,
  loadingLabel = 'Chargement…',
  pressed = false,
  fullWidth = true,
  disabled = false,
  icon,
  children,
  className = '',
  type = 'button',
  ...rest
}: SecondaryButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      aria-pressed={pressed || undefined}
      className={[
        'inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-gutter-lg py-gutter-md rounded-lg border font-bold text-base leading-5 tracking-[0.1px] text-center whitespace-normal transition-[transform,background-color] duration-120 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime',
        fullWidth ? 'w-full' : '',
        pressed
          ? 'bg-surface text-on-surface border-accent-lime scale-[0.98]'
          : loading
            ? 'bg-card text-on-card border-border-interactive opacity-80 cursor-wait'
            : disabled
              ? 'bg-card text-dim-text border-border-interactive opacity-60 cursor-not-allowed'
              : 'bg-card text-on-card border-border-interactive hover:bg-surface active:scale-[0.98]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {loading ? (
        <>
          <SpinnerIcon className="w-5 h-5 animate-spin shrink-0 text-accent-lime" />
          <span>{loadingLabel}</span>
        </>
      ) : (
        <>
          {icon}
          <span>{children}</span>
        </>
      )}
    </button>
  );
}

export type TextButtonTone = 'default' | 'accent' | 'danger';

export interface TextButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: TextButtonTone;
  icon?: ReactNode;
}

const textToneClasses: Record<TextButtonTone, string> = {
  default: 'text-dim-text hover:text-on-surface',
  accent: 'text-accent-text hover:brightness-95',
  danger: 'text-error hover:brightness-95',
};

export function TextButton({
  tone = 'default',
  icon,
  disabled = false,
  children,
  className = '',
  type = 'button',
  ...rest
}: TextButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={[
        'inline-flex items-center justify-center gap-gutter-xs min-h-[44px] min-w-[44px] px-gutter-md rounded-sm font-semibold text-base leading-5 underline underline-offset-4 transition-[color,opacity,transform] duration-120 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime whitespace-nowrap',
        disabled ? 'text-dim-text opacity-50 cursor-not-allowed no-underline' : `${textToneClasses[tone]} active:scale-[0.98]`,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {icon}
      <span>{children}</span>
    </button>
  );
}
