import type {SVGProps} from 'react';

type IconProps = SVGProps<SVGSVGElement>;

function baseProps(className?: string): SVGProps<SVGSVGElement> {
  return {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2.2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    className: className ?? 'w-5 h-5 shrink-0',
  };
}

export function LightbulbIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} {...rest}>
      <path d="M9 18h6" />
      <path d="M10 22h4" />
      <path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14" />
    </svg>
  );
}

export function CheckIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} strokeWidth={2.8} {...rest}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export function CloseIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} strokeWidth={2.5} {...rest}>
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  );
}

export function AlertCircleIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} {...rest}>
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}

export function AlertTriangleIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} {...rest}>
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

export function InfoIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} {...rest}>
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="16" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12.01" y2="8" />
    </svg>
  );
}

export function LockIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} {...rest}>
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

export function StreakIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} {...rest}>
      <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
    </svg>
  );
}

export function BoltIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} {...rest}>
      <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
    </svg>
  );
}

export function ArrowLeftIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} {...rest}>
      <path d="M19 12H5" />
      <polyline points="12 19 5 12 12 5" />
    </svg>
  );
}

export function RouteIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} {...rest}>
      <circle cx="6" cy="19" r="3" />
      <path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" />
      <circle cx="18" cy="5" r="3" />
    </svg>
  );
}

export function ChartIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} {...rest}>
      <path d="M18 20V10" />
      <path d="M12 20V4" />
      <path d="M6 20v-6" />
    </svg>
  );
}

export function UserIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} {...rest}>
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

export function SpinnerIcon({className, ...rest}: IconProps) {
  return (
    <svg
      {...baseProps(className ?? 'w-5 h-5 animate-spin shrink-0')}
      strokeWidth={2.5}
      {...rest}
    >
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );
}

export function RefreshIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} {...rest}>
      <polyline points="23 4 23 10 17 10" />
      <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
    </svg>
  );
}

export function WifiOffIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} {...rest}>
      <path d="M2 8.82a15 15 0 0 1 20 0" />
      <path d="M5 12.859a10 10 0 0 1 14 0" />
      <path d="M8.5 16.429a5 5 0 0 1 7 0" />
      <line x1="2" y1="2" x2="22" y2="22" />
    </svg>
  );
}

export function UserCheckIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} {...rest}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="8.5" cy="7" r="4" />
      <polyline points="17 11 19 13 23 9" />
    </svg>
  );
}

export function CheckCircleIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} {...rest}>
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  );
}

export function CodeIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} {...rest}>
      <polyline points="16 18 22 12 16 6" />
      <polyline points="8 6 2 12 8 18" />
    </svg>
  );
}

export function HeartIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} strokeWidth={2} {...rest}>
      <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
    </svg>
  );
}

export function BarChartIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} strokeWidth={2} {...rest}>
      <path d="M3 3v18h18" />
      <path d="M18 17V9" />
      <path d="M13 17V5" />
      <path d="M8 17v-3" />
    </svg>
  );
}

export function SignalBarsIcon({
  level,
  className,
  ...rest
}: IconProps & {level: 1 | 2 | 3}) {
  return (
    <svg {...baseProps(className)} strokeWidth={2.4} {...rest}>
      <line x1="6" y1="20" x2="6" y2="14" />
      <line x1="12" y1="20" x2="12" y2={level >= 2 ? 10 : 18} opacity={level >= 2 ? 1 : 0.35} />
      <line x1="18" y1="20" x2="18" y2={level === 3 ? 5 : 18} opacity={level === 3 ? 1 : 0.35} />
    </svg>
  );
}

export function ChevronRightIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} {...rest}>
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

export function ClockIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} {...rest}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 6v6l4 2" />
    </svg>
  );
}

export function FlagIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} strokeWidth={2} {...rest}>
      <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
      <line x1="4" y1="22" x2="4" y2="15" />
    </svg>
  );
}

export function GlobeIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} strokeWidth={2} {...rest}>
      <circle cx="12" cy="12" r="10" />
      <line x1="2" y1="12" x2="22" y2="12" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  );
}

export function SunIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} strokeWidth={2} {...rest}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  );
}

export function MoonIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} strokeWidth={2} {...rest}>
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

export function VolumeIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} strokeWidth={2} {...rest}>
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  );
}

export function SparklesIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} strokeWidth={2} {...rest}>
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
      <path d="M5 3v4M3 5h4M19 17v4M17 19h4" />
    </svg>
  );
}

export function DownloadIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} strokeWidth={2} {...rest}>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

export function MessageIcon({className, ...rest}: IconProps) {
  return (
    <svg {...baseProps(className)} strokeWidth={2} {...rest}>
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    </svg>
  );
}

