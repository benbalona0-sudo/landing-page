import type {ReactNode} from 'react';
import {ArrowLeftIcon, ChartIcon, CloseIcon, LightbulbIcon, RouteIcon, UserIcon} from './icons';

export interface TopBarProps {
  variant?: 'brand' | 'contextual';
  title?: string;
  center?: ReactNode;
  right?: ReactNode;
  leadingIcon?: 'back' | 'close';
  leadingLabel?: string;
  onBack?: () => void;
  inline?: boolean;
  className?: string;
}

export function TopBar({
  variant = 'brand',
  title,
  center,
  right,
  leadingIcon = 'back',
  leadingLabel,
  onBack,
  inline = false,
  className = '',
}: TopBarProps) {
  const positionClass = inline ? 'relative' : 'sticky top-0 z-30';

  if (variant === 'brand') {
    return (
      <header
        className={[
          positionClass,
          'w-full min-h-[60px] px-page-margin py-gutter-sm bg-brand-indigo text-on-brand-indigo flex items-center justify-between gap-gutter-md',
          inline ? 'rounded-lg' : '',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className="inline-flex items-center gap-gutter-sm min-w-0">
          <span
            className="inline-flex items-center justify-center w-9 h-9 rounded-sm bg-accent-lime text-on-accent-lime shrink-0"
            aria-hidden="true"
          >
            <LightbulbIcon className="w-5 h-5" />
          </span>
          <span className="font-bold text-lg tracking-tight whitespace-nowrap truncate">
            {title ?? 'Lumo'}
          </span>
        </div>
        {right && <div className="flex items-center gap-gutter-sm shrink-0">{right}</div>}
      </header>
    );
  }

  const resolvedLeadingLabel =
    leadingLabel ?? (leadingIcon === 'close' ? 'Fermer' : 'Retour');

  return (
    <header
      className={[
        positionClass,
        'w-full min-h-[60px] px-gutter-sm py-gutter-xs bg-surface text-on-surface border-b border-border-interactive/40 flex items-center justify-between gap-gutter-sm',
        inline ? 'rounded-lg border border-border-interactive/40' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="flex items-center gap-gutter-xs shrink-0">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label={resolvedLeadingLabel}
            className="inline-flex items-center justify-center min-w-[48px] min-h-[48px] rounded-lg text-on-surface hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime"
          >
            {leadingIcon === 'close' ? (
              <CloseIcon className="w-6 h-6" />
            ) : (
              <ArrowLeftIcon className="w-6 h-6" />
            )}
          </button>
        )}
      </div>

      <div className="flex-1 min-w-0 flex items-center justify-center px-gutter-xs">
        {center ?? (
          title && (
            <span className="font-bold text-base leading-6 text-on-surface truncate">
              {title}
            </span>
          )
        )}
      </div>

      <div className="flex items-center justify-end gap-gutter-xs min-w-[48px] shrink-0">
        {right}
      </div>
    </header>
  );
}

export type BottomNavTab = 'parcours' | 'progression' | 'profil';

export interface BottomNavProps {
  activeTab: BottomNavTab;
  onSelect: (tab: BottomNavTab) => void;
  inline?: boolean;
  className?: string;
}

const navItems: Array<{id: BottomNavTab; label: string}> = [
  {id: 'parcours', label: 'Parcours'},
  {id: 'progression', label: 'Progression'},
  {id: 'profil', label: 'Profil'},
];

function NavIcon({id}: {id: BottomNavTab}) {
  switch (id) {
    case 'parcours':
      return <RouteIcon className="w-6 h-6 shrink-0" />;
    case 'progression':
      return <ChartIcon className="w-6 h-6 shrink-0" />;
    case 'profil':
      return <UserIcon className="w-6 h-6 shrink-0" />;
  }
}

export function BottomNav({
  activeTab,
  onSelect,
  inline = false,
  className = '',
}: BottomNavProps) {
  return (
    <nav
      aria-label="Navigation principale"
      className={[
        inline ? 'relative w-full rounded-lg border border-border-interactive/40' : 'fixed bottom-0 left-0 right-0 z-30 border-t border-border-interactive/40',
        'bg-card text-on-card',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="max-w-md mx-auto grid grid-cols-3">
        {navItems.map((item) => {
          const isActive = item.id === activeTab;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={[
                'min-h-[60px] px-gutter-xs py-gutter-sm flex flex-col items-center justify-center gap-gutter-xs text-base leading-5 font-semibold whitespace-nowrap transition-[color,background-color,transform] duration-150 ease-out active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-lime',
                isActive
                  ? 'text-accent-text border-t-2 border-accent-lime bg-brand-indigo/15'
                  : 'text-dim-text border-t-2 border-transparent hover:text-on-card',
              ].join(' ')}
            >
              <NavIcon id={item.id} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
