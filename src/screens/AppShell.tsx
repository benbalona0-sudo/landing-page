import {useEffect, useState, type ReactNode} from 'react';
import {navigate} from '../app/router';
import {getTrialCountdown, isActiveTrial} from '../config/trial';
import {clearTrialNotice, useAuth} from '../data/authStore';
import {toggleTheme, useProfile} from '../data/profileStore';
import {useProgress} from '../data/progressStore';
import {useOnlineStatus} from '../lib/registerServiceWorker';
import {
  BoltIcon,
  BottomNav,
  Card,
  Chip,
  ClockIcon,
  MoonIcon,
  SecondaryButton,
  SparklesIcon,
  StreakIcon,
  SunIcon,
  Toast,
  TopBar,
  WifiOffIcon,
  playTapSound,
  type BottomNavTab,
} from '../ui';
import {LumoPlusSheet} from './LumoPlusSheet';

const TAB_ROUTES: Record<BottomNavTab, string> = {
  parcours: '/parcours',
  progression: '/progression',
  profil: '/profil',
};

export interface AppShellProps {
  activeTab: BottomNavTab;
  children: ReactNode;
}

export function AppShell({activeTab, children}: AppShellProps) {
  const profile = useProfile();
  const auth = useAuth();
  const progress = useProgress();
  const isOnline = useOnlineStatus();
  const [trialSheetOpen, setTrialSheetOpen] = useState(false);

  useEffect(() => {
    if (!auth.trialNotice) {
      return;
    }
    const timer = window.setTimeout(() => clearTrialNotice(), 5000);
    return () => window.clearTimeout(timer);
  }, [auth.trialNotice]);

  const streakLabel = `${progress.streak} ${progress.streak > 1 ? 'jours' : 'jour'}`;
  const xpLabel = `${progress.xp} XP`;
  const isLight = profile.theme === 'light';
  const trialActive = isActiveTrial(auth.subscription);
  const trialCountdown = trialActive ? getTrialCountdown(auth.subscription.expiresAt) : null;

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface max-w-md mx-auto relative">
      <TopBar
        variant="brand"
        right={
          <>
            <Chip
              variant="accent"
              ariaLabel={`Série actuelle : ${streakLabel}`}
              icon={<StreakIcon className="w-4 h-4 shrink-0" />}
            >
              {streakLabel}
            </Chip>
            <Chip
              variant="accent"
              ariaLabel={`Points d'expérience : ${xpLabel}`}
              icon={<BoltIcon className="w-4 h-4 shrink-0" />}
            >
              {xpLabel}
            </Chip>
            <button
              type="button"
              onClick={() => {
                playTapSound();
                toggleTheme();
              }}
              aria-label={isLight ? 'Passer en mode sombre' : 'Passer en mode journée'}
              title={isLight ? 'Mode sombre' : 'Mode journée'}
              className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full bg-surface text-on-surface border border-border-interactive/60 transition-[transform,background-color] duration-150 ease-out active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime shrink-0"
            >
              {isLight ? (
                <MoonIcon className="w-5 h-5" />
              ) : (
                <SunIcon className="w-5 h-5 text-accent-lime" />
              )}
            </button>
          </>
        }
      />

      <main className="flex-1 px-page-margin pt-gutter-lg pb-28 flex flex-col gap-section">
        {auth.trialNotice && (
          <Toast
            tone={auth.trialNotice.tone === 'success' ? 'success' : 'error'}
            label="Essai gratuit"
            title={auth.trialNotice.message}
            onDismiss={() => clearTrialNotice()}
          />
        )}

        {trialCountdown && trialCountdown.active && (
          trialCountdown.isLastDay ? (
            <Card variant="warning" className="flex flex-col gap-gutter-sm" role="status">
              <div className="flex items-center gap-gutter-sm">
                <ClockIcon className="w-5 h-5 text-warning shrink-0" />
                <p className="text-base font-bold text-on-card leading-6 tabular-nums">
                  {trialCountdown.label}
                </p>
              </div>
              <p className="text-base text-on-card leading-6">
                Ton essai Lumo Plus se termine bientôt. Choisis un forfait pour garder l’accès à tous les modules de ta filière.
              </p>
              <SecondaryButton
                onClick={() => {
                  playTapSound();
                  setTrialSheetOpen(true);
                }}
                icon={<SparklesIcon className="w-5 h-5 shrink-0" />}
              >
                Voir les offres Lumo Plus
              </SecondaryButton>
            </Card>
          ) : (
            <Card variant="brand" className="flex items-center gap-gutter-sm" role="status">
              <SparklesIcon className="w-5 h-5 text-accent-lime shrink-0" />
              <p className="text-base font-semibold text-on-brand-indigo leading-6 tabular-nums">
                {trialCountdown.label}
              </p>
            </Card>
          )
        )}

        {!isOnline && (
          <Card variant="warning" className="flex items-start gap-gutter-sm" role="status">
            <WifiOffIcon className="w-5 h-5 text-warning shrink-0 mt-0.5" />
            <p className="text-base text-on-card leading-6">
              Connexion coupée : tu peux revoir les leçons déjà chargées. Tes réponses
              seront envoyées dès le retour d’internet.
            </p>
          </Card>
        )}
        {children}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelect={(tab) => {
          playTapSound();
          navigate(TAB_ROUTES[tab]);
        }}
      />

      {trialCountdown && trialCountdown.active && trialCountdown.isLastDay && (
        <LumoPlusSheet
          open={trialSheetOpen}
          onClose={() => setTrialSheetOpen(false)}
          trigger="trial_ended"
        />
      )}
    </div>
  );
}
