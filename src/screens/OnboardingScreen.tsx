import {useEffect, useState, type FormEvent} from 'react';
import {navigate, replaceRoute} from '../app/router';
import {APP_CONFIG, isTrackOpen, type FiliereId} from '../config/appConfig';
import {setLocalRemoteProfileCache, useAuth} from '../data/authStore';
import {
  completeOnboarding,
  markTrackNotified,
  toggleTheme,
  TRACK_LABELS,
  updateProfile,
  useProfile,
  type DailyGoal,
  type LevelId,
  type TrackId,
  type UpcomingTrackId,
} from '../data/profileStore';
import {
  dailyGoalToMinutes,
  joinWaitlist,
  mapTrackToFiliere,
  saveRemoteProfile,
} from '../services/accountService';
import {trackEvent} from '../services/funnelService';
import {
  AlertCircleIcon,
  BarChartIcon,
  BottomSheet,
  Card,
  CheckCircleIcon,
  Chip,
  CodeIcon,
  GlobeIcon,
  HeartIcon,
  LightbulbIcon,
  MoonIcon,
  PrimaryButton,
  SelectableCard,
  SignalBarsIcon,
  SunIcon,
  TextButton,
  Toast,
  playSelectSound,
  playTapSound,
} from '../ui';

export type OnboardingStep = 1 | 2 | 3 | 4;

function OnboardingProgress({step}: {step: OnboardingStep}) {
  const profile = useProfile();
  const isLight = profile.theme === 'light';

  return (
    <header className="flex items-center justify-between pt-gutter-xs gap-gutter-sm">
      <div
        className="flex items-center gap-gutter-sm"
        role="progressbar"
        aria-valuenow={step}
        aria-valuemin={1}
        aria-valuemax={4}
        aria-label={`Étape ${step} sur 4`}
      >
        {([1, 2, 3, 4] as const).map((dot) => {
          const isActive = dot === step;
          const isCompleted = dot < step;
          return (
            <span
              key={dot}
              aria-current={isActive ? 'step' : undefined}
              className={[
                'h-2.5 rounded-full transition-all duration-150 ease-out',
                isActive
                  ? 'w-8 bg-accent-lime'
                  : isCompleted
                    ? 'w-2.5 bg-border-interactive'
                    : 'w-2.5 bg-card border border-border-interactive',
              ].join(' ')}
            />
          );
        })}
      </div>

      <div className="flex items-center gap-gutter-sm">
        <span className="font-bold text-base text-dim-text tabular-nums">
          {step} / 4
        </span>
        <button
          type="button"
          onClick={() => {
            playTapSound();
            toggleTheme();
          }}
          aria-label={isLight ? 'Passer en mode sombre' : 'Passer en mode journée'}
          className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full bg-card text-on-card border border-border-interactive/60 transition-transform duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime"
        >
          {isLight ? (
            <MoonIcon className="w-5 h-5" />
          ) : (
            <SunIcon className="w-5 h-5 text-accent-lime" />
          )}
        </button>
      </div>
    </header>
  );
}

function WelcomeStep() {
  return (
    <div className="min-h-screen flex flex-col justify-between gap-gutter-xl bg-surface text-on-surface max-w-md mx-auto px-page-margin py-gutter-xl">
      <OnboardingProgress step={1} />

      <main className="flex-1 flex flex-col justify-center gap-gutter-xl animate-lumo-enter">
        <div className="flex flex-col items-start gap-gutter-lg">
          <div
            className="w-24 h-24 rounded-xl bg-brand-indigo flex items-center justify-center shrink-0 animate-lumo-victory animate-lumo-glow"
            aria-hidden="true"
          >
            <LightbulbIcon className="w-14 h-14 text-accent-lime" strokeWidth={2} />
          </div>

          <div className="flex flex-col gap-gutter-sm">
            <h1 className="text-[28px] leading-[34px] tracking-[-0.3px] font-bold text-on-surface text-balance">
              Apprends l&apos;anglais et ta filière
            </h1>
            <p className="text-base leading-6 text-dim-text text-pretty">
              Des quiz courts adaptés à tes études.
            </p>
          </div>
        </div>

        <Card variant="outlined" className="p-gutter-lg animate-lumo-pop">
          <ul className="flex flex-col gap-gutter-md" aria-label="Avantages clés">
            <li className="flex items-center gap-gutter-md">
              <span
                className="w-9 h-9 rounded-md bg-surface flex items-center justify-center shrink-0 text-accent-text"
                aria-hidden="true"
              >
                <GlobeIcon className="w-5 h-5" />
              </span>
              <span className="text-base text-on-card leading-6">
                Anglais général ou filière
              </span>
            </li>

            <li className="flex items-center gap-gutter-md">
              <span
                className="w-9 h-9 rounded-md bg-surface flex items-center justify-center shrink-0 text-accent-text"
                aria-hidden="true"
              >
                <CheckCircleIcon className="w-5 h-5" />
              </span>
              <span className="text-base text-on-card leading-6">
                Essai gratuit · dès 300 F / semaine
              </span>
            </li>
          </ul>
        </Card>
      </main>

      <footer className="flex flex-col items-center gap-gutter-md pb-gutter-xs">
        <PrimaryButton
          onClick={() => {
            playTapSound();
            navigate('/onboarding/filiere');
          }}
        >
          Commencer
        </PrimaryButton>
      </footer>
    </div>
  );
}

function TrackStep({savedTrack}: {savedTrack: TrackId | null}) {
  const auth = useAuth();
  const profile = useProfile();
  const [selectedTrack, setSelectedTrack] = useState<TrackId | null>(savedTrack);
  const [waitlistTrack, setWaitlistTrack] = useState<UpcomingTrackId | null>(null);
  const [waitlistEmail, setWaitlistEmail] = useState(auth.user?.email ?? '');
  const [waitlistLoading, setWaitlistLoading] = useState(false);
  const [waitlistError, setWaitlistError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!toastMessage) {
      return;
    }
    const timer = window.setTimeout(() => setToastMessage(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const openWaitlist = (trackId: UpcomingTrackId) => {
    playTapSound();
    setWaitlistEmail(auth.user?.email ?? '');
    setWaitlistError(null);
    setWaitlistTrack(trackId);
  };

  const handleWaitlistSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!waitlistTrack) {
      return;
    }
    playTapSound();
    setWaitlistError(null);
    setWaitlistLoading(true);
    try {
      const res = await joinWaitlist(waitlistEmail, waitlistTrack as FiliereId);
      if (!res.ok) {
        setWaitlistError(res.error ?? 'Inscription impossible.');
        return;
      }
      markTrackNotified(waitlistTrack);
      const trackLabel =
        waitlistTrack === 'sante' ? 'Santé' : 'Finance / Comptabilité';
      setToastMessage(
        res.data?.alreadyRegistered
          ? `Tu es déjà inscrit sur la liste d’attente (${trackLabel}).`
          : `Merci ! On te prévient dès l’ouverture de ${trackLabel}.`,
      );
      setWaitlistTrack(null);
    } finally {
      setWaitlistLoading(false);
    }
  };

  const handleContinue = () => {
    if (!selectedTrack) {
      return;
    }
    updateProfile({track: selectedTrack});
    navigate('/onboarding/niveau');
  };

  const santeOpen = isTrackOpen('sante');
  const financeOpen = isTrackOpen('finance');
  const waitlistTitle =
    waitlistTrack === 'sante' ? 'Santé' : 'Finance / Comptabilité';

  return (
    <div className="min-h-screen flex flex-col justify-between gap-gutter-lg bg-surface text-on-surface max-w-md mx-auto px-page-margin py-gutter-xl">
      <OnboardingProgress step={2} />

      <main className="flex-1 flex flex-col gap-gutter-lg pt-gutter-sm animate-lumo-enter">
        <h1 className="text-[28px] leading-[34px] tracking-[-0.3px] font-bold text-on-surface text-balance">
          Choisis ta filière
        </h1>

        <div className="flex flex-col gap-gutter-md" role="radiogroup" aria-label="Choix de la filière">
          <SelectableCard
            title="Anglais · Informatique"
            description="Filière ouverte · Mots techniques et exercices pratiques"
            selected={selectedTrack === 'informatique'}
            onClick={() => {
              playSelectSound();
              setSelectedTrack('informatique');
            }}
            leading={
              <span
                className={[
                  'w-12 h-12 rounded-md flex items-center justify-center shrink-0',
                  selectedTrack === 'informatique'
                    ? 'bg-brand-indigo text-accent-lime'
                    : 'bg-surface text-on-card',
                ].join(' ')}
                aria-hidden="true"
              >
                <CodeIcon className="w-6 h-6" />
              </span>
            }
          />

          <SelectableCard
            title={APP_CONFIG.generalEnglishModule.label}
            description={APP_CONFIG.generalEnglishModule.description}
            selected={selectedTrack === 'anglais-general'}
            onClick={() => {
              playSelectSound();
              setSelectedTrack('anglais-general');
            }}
            leading={
              <span
                className={[
                  'w-12 h-12 rounded-md flex items-center justify-center shrink-0',
                  selectedTrack === 'anglais-general'
                    ? 'bg-brand-indigo text-accent-lime'
                    : 'bg-surface text-on-card',
                ].join(' ')}
                aria-hidden="true"
              >
                <GlobeIcon className="w-6 h-6" />
              </span>
            }
          />

          {!santeOpen && (
            <Card
              variant="base"
              className="bg-card/70 text-dim-text border-border-interactive/40 p-gutter-lg flex items-start gap-gutter-md"
            >
              <span
                className="w-12 h-12 rounded-md bg-surface text-dim-text flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <HeartIcon className="w-6 h-6" />
              </span>
              <div className="flex-1 min-w-0 flex flex-col gap-gutter-xs">
                <div className="flex items-center gap-gutter-sm flex-wrap">
                  <span className="text-lg font-bold text-dim-text leading-6">
                    Santé
                  </span>
                  <Chip variant={profile.notifiedTracks.includes('sante') ? 'success' : 'warning'}>
                    {profile.notifiedTracks.includes('sante') ? 'Inscrit' : 'Bientôt'}
                  </Chip>
                </div>
                <TextButton
                  onClick={() => openWaitlist('sante')}
                  className="self-start !px-0 !justify-start text-on-surface hover:text-accent-lime"
                >
                  {profile.notifiedTracks.includes('sante')
                    ? 'Modifier mon e-mail'
                    : 'Préviens-moi'}
                </TextButton>
              </div>
            </Card>
          )}

          {!financeOpen && (
            <Card
              variant="base"
              className="bg-card/70 text-dim-text border-border-interactive/40 p-gutter-lg flex items-start gap-gutter-md"
            >
              <span
                className="w-12 h-12 rounded-md bg-surface text-dim-text flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <BarChartIcon className="w-6 h-6" />
              </span>
              <div className="flex-1 min-w-0 flex flex-col gap-gutter-xs">
                <div className="flex items-center gap-gutter-sm flex-wrap">
                  <span className="text-lg font-bold text-dim-text leading-6">
                    Finance / comptabilité
                  </span>
                  <Chip variant={profile.notifiedTracks.includes('finance') ? 'success' : 'warning'}>
                    {profile.notifiedTracks.includes('finance') ? 'Inscrit' : 'Bientôt'}
                  </Chip>
                </div>
                <TextButton
                  onClick={() => openWaitlist('finance')}
                  className="self-start !px-0 !justify-start text-on-surface hover:text-accent-lime"
                >
                  {profile.notifiedTracks.includes('finance')
                    ? 'Modifier mon e-mail'
                    : 'Préviens-moi'}
                </TextButton>
              </div>
            </Card>
          )}
        </div>

        {toastMessage && (
          <Toast
            tone="success"
            title={toastMessage}
            onDismiss={() => setToastMessage(null)}
          />
        )}
      </main>

      <footer className="flex flex-col items-center gap-gutter-sm pt-gutter-md">
        <PrimaryButton
          disabled={!selectedTrack}
          onClick={() => {
            playTapSound();
            handleContinue();
          }}
        >
          Continuer
        </PrimaryButton>
        <TextButton
          onClick={() => {
            playTapSound();
            navigate('/onboarding/bienvenue');
          }}
        >
          Retour
        </TextButton>
      </footer>

      <BottomSheet
        open={Boolean(waitlistTrack)}
        title={`Être prévenu · ${waitlistTitle}`}
        onClose={() => setWaitlistTrack(null)}
      >
        <form onSubmit={handleWaitlistSubmit} className="flex flex-col gap-gutter-md" noValidate>
          <p className="text-base text-dim-text leading-6">
            Laisse ton e-mail : on t’écrit uniquement quand la filière{' '}
            <strong className="text-on-card">{waitlistTitle}</strong> ouvre.
          </p>

          {waitlistError && (
            <Card variant="error" className="flex items-start gap-gutter-sm" role="alert">
              <AlertCircleIcon className="w-5 h-5 text-error shrink-0 mt-0.5" />
              <p className="text-base text-on-error-surface">{waitlistError}</p>
            </Card>
          )}

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="waitlist-email" className="text-base font-semibold text-on-card">
              Ton adresse e-mail
            </label>
            <input
              id="waitlist-email"
              type="email"
              required
              autoComplete="email"
              value={waitlistEmail}
              onChange={(e) => setWaitlistEmail(e.target.value)}
              placeholder="etudiant@exemple.com"
              className="w-full min-h-[48px] px-gutter-md rounded-md bg-surface text-on-surface border border-border-interactive text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime"
            />
          </div>

          <PrimaryButton
            type="submit"
            loading={waitlistLoading}
            loadingLabel="Enregistrement…"
          >
            M’inscrire sur la liste
          </PrimaryButton>
        </form>
      </BottomSheet>
    </div>
  );
}

const LEVEL_OPTIONS: Array<{
  id: LevelId;
  title: string;
  description: string;
  bars: 1 | 2 | 3;
}> = [
  {
    id: 'debutant',
    title: 'Débutant',
    description: 'Je découvre',
    bars: 1,
  },
  {
    id: 'intermediaire',
    title: 'Intermédiaire',
    description: "J'ai les bases",
    bars: 2,
  },
  {
    id: 'avance',
    title: 'Avancé',
    description: "Je veux m'entraîner à fond",
    bars: 3,
  },
];

function LevelStep({
  savedTrack,
  savedLevel,
  hasTrack,
}: {
  savedTrack: TrackId | null;
  savedLevel: LevelId | null;
  hasTrack: boolean;
}) {
  const [selectedLevel, setSelectedLevel] = useState<LevelId | null>(savedLevel);
  const trackLabel = TRACK_LABELS[savedTrack ?? 'informatique'].toLowerCase();

  useEffect(() => {
    if (!hasTrack) {
      replaceRoute('/onboarding/filiere');
    }
  }, [hasTrack]);

  const handleContinue = () => {
    if (!selectedLevel) {
      return;
    }
    updateProfile({level: selectedLevel});
    navigate('/onboarding/objectif');
  };

  return (
    <div className="min-h-screen flex flex-col justify-between gap-gutter-lg bg-surface text-on-surface max-w-md mx-auto px-page-margin py-gutter-xl">
      <OnboardingProgress step={3} />

      <main className="flex-1 flex flex-col gap-gutter-lg pt-gutter-sm animate-lumo-enter">
        <h1 className="text-[28px] leading-[34px] tracking-[-0.3px] font-bold text-on-surface text-balance">
          Ton niveau ?
        </h1>

        <div
          className="flex flex-col gap-gutter-md"
          role="radiogroup"
          aria-label={`Choix du niveau en ${trackLabel}`}
        >
          {LEVEL_OPTIONS.map((option) => {
            const isSelected = selectedLevel === option.id;
            return (
              <SelectableCard
                key={option.id}
                title={option.title}
                description={option.description}
                selected={isSelected}
                onClick={() => {
                  playSelectSound();
                  setSelectedLevel(option.id);
                }}
                leading={
                  <span
                    className={[
                      'w-12 h-12 rounded-md flex items-center justify-center shrink-0 transition-transform duration-150',
                      isSelected
                        ? 'bg-brand-indigo text-accent-lime scale-105'
                        : 'bg-surface text-on-card',
                    ].join(' ')}
                    aria-hidden="true"
                  >
                    <SignalBarsIcon level={option.bars} className="w-6 h-6" />
                  </span>
                }
              />
            );
          })}
        </div>
      </main>

      <footer className="flex flex-col items-center gap-gutter-sm pt-gutter-md">
        <PrimaryButton
          disabled={!selectedLevel}
          onClick={() => {
            playTapSound();
            handleContinue();
          }}
        >
          Continuer
        </PrimaryButton>
        <TextButton
          onClick={() => {
            playTapSound();
            navigate('/onboarding/filiere');
          }}
        >
          Retour
        </TextButton>
      </footer>
    </div>
  );
}

function GoalStep({
  savedTrack,
  savedLevel,
  savedGoal,
}: {
  savedTrack: TrackId | null;
  savedLevel: LevelId | null;
  savedGoal: DailyGoal;
}) {
  const auth = useAuth();
  const [selectedGoal, setSelectedGoal] = useState<DailyGoal>(savedGoal || 2);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!savedTrack) {
      replaceRoute('/onboarding/filiere');
    } else if (!savedLevel) {
      replaceRoute('/onboarding/niveau');
    }
  }, [savedTrack, savedLevel]);

  const handleFinish = async () => {
    if (!selectedGoal || !savedTrack || !savedLevel) {
      return;
    }
    playTapSound();
    setSaving(true);
    try {
      completeOnboarding({
        track: savedTrack,
        level: savedLevel,
        dailyGoal: selectedGoal,
      });
      trackEvent('onboarding_done');

      if (auth.user) {
        const res = await saveRemoteProfile(auth.user.id, {
          filiere: mapTrackToFiliere(savedTrack),
          niveau: savedLevel,
          objectif_minutes: dailyGoalToMinutes(selectedGoal),
        });
        if (res.ok && res.data) {
          setLocalRemoteProfileCache(res.data);
        }
      }

      replaceRoute('/');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between gap-gutter-lg bg-surface text-on-surface max-w-md mx-auto px-page-margin py-gutter-xl">
      <OnboardingProgress step={4} />

      <main className="flex-1 flex flex-col gap-gutter-lg pt-gutter-sm animate-lumo-enter">
        <h1 className="text-[28px] leading-[34px] tracking-[-0.3px] font-bold text-on-surface text-balance">
          Ton objectif du jour
        </h1>

        <div
          className="flex flex-col gap-gutter-md"
          role="radiogroup"
          aria-label="Objectif quotidien en minutes"
        >
          <SelectableCard
            title={`${APP_CONFIG.onboarding.dailyMinutesOptions[0]} min / jour`}
            badge={<Chip variant="default">Tranquille</Chip>}
            selected={selectedGoal === 1}
            onClick={() => {
              playSelectSound();
              setSelectedGoal(1);
            }}
          />

          <SelectableCard
            title={`${APP_CONFIG.onboarding.dailyMinutesOptions[1]} min / jour`}
            badge={
              <Chip variant="brand" className="text-accent-lime">
                Régulier
              </Chip>
            }
            selected={selectedGoal === 2}
            onClick={() => {
              playSelectSound();
              setSelectedGoal(2);
            }}
          />

          <SelectableCard
            title={`${APP_CONFIG.onboarding.dailyMinutesOptions[2]} min / jour`}
            badge={<Chip variant="accent">Sérieux</Chip>}
            selected={selectedGoal === 3}
            onClick={() => {
              playSelectSound();
              setSelectedGoal(3);
            }}
          />
        </div>
      </main>

      <footer className="flex flex-col items-center gap-gutter-sm pt-gutter-sm">
        <PrimaryButton
          disabled={!selectedGoal}
          loading={saving}
          loadingLabel="Enregistrement…"
          onClick={handleFinish}
        >
          C&apos;est parti !
        </PrimaryButton>
        <TextButton
          onClick={() => {
            playTapSound();
            navigate('/onboarding/niveau');
          }}
        >
          Retour
        </TextButton>
      </footer>
    </div>
  );
}

export function resolveOnboardingStep(route: string): OnboardingStep {
  switch (route) {
    case '/onboarding/filiere':
      return 2;
    case '/onboarding/niveau':
      return 3;
    case '/onboarding/objectif':
      return 4;
    case '/onboarding':
    case '/onboarding/bienvenue':
    default:
      return 1;
  }
}

export function OnboardingScreen({step}: {step: OnboardingStep}) {
  const profile = useProfile();

  switch (step) {
    case 1:
      return <WelcomeStep />;
    case 2:
      return <TrackStep savedTrack={profile.track} />;
    case 3:
      return (
        <LevelStep
          savedTrack={profile.track}
          savedLevel={profile.level}
          hasTrack={Boolean(profile.track)}
        />
      );
    case 4:
      return (
        <GoalStep
          savedTrack={profile.track}
          savedLevel={profile.level}
          savedGoal={profile.dailyGoal}
        />
      );
  }
}
