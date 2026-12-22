import {useEffect, useState, type FormEvent} from 'react';
import {navigate, replaceRoute} from '../app/router';
import {APP_CONFIG, isTrackOpen, type FiliereId} from '../config/appConfig';
import {
  ONBOARDING_MICRO_DEMO,
  buildOnboardingRoadmap,
  getDailyGoalMeta,
  getLevelAdaptation,
  getTrackHighlight,
} from '../config/onboarding';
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
  CheckIcon,
  CloseIcon,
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
  VolumeIcon,
  isSpeechSupported,
  playCorrectSound,
  playSelectSound,
  playTapSound,
  playWrongSound,
  speakEnglish,
} from '../ui';

export type OnboardingStep = 1 | 2 | 3 | 4;

function OnboardingProgress({step}: {step: OnboardingStep}) {
  const profile = useProfile();
  const isLight = profile.theme === 'light';
  const percent = Math.round((step / 4) * 100);

  return (
    <header className="flex items-center justify-between pt-gutter-xs gap-gutter-md">
      <div className="flex-1 min-w-0 flex flex-col gap-gutter-xs">
        <div
          className="h-2.5 w-full rounded-full bg-card overflow-hidden border border-border-interactive/40"
          role="progressbar"
          aria-valuenow={step}
          aria-valuemin={1}
          aria-valuemax={4}
          aria-label={`Étape ${step} sur 4`}
        >
          <div
            className="h-full bg-accent-lime rounded-full transition-all duration-300 ease-out"
            style={{width: `${percent}%`}}
          />
        </div>
      </div>

      <div className="flex items-center gap-gutter-sm shrink-0">
        <span className="font-bold text-base text-dim-text tabular-nums whitespace-nowrap">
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
  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(null);
  const speechOk = isSpeechSupported();

  const selectedChoice = ONBOARDING_MICRO_DEMO.choices.find(
    (c) => c.id === selectedChoiceId,
  );
  const answeredCorrectly = Boolean(selectedChoice?.isCorrect);
  const answeredWrongly = Boolean(selectedChoice && !selectedChoice.isCorrect);

  const handlePickChoice = (choiceId: string, isCorrect: boolean) => {
    setSelectedChoiceId(choiceId);
    if (isCorrect) {
      playCorrectSound();
    } else {
      playWrongSound();
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between gap-gutter-xl bg-surface text-on-surface max-w-lg mx-auto px-page-margin py-gutter-xl">
      <OnboardingProgress step={1} />

      <main className="flex-1 flex flex-col justify-center gap-gutter-lg animate-lumo-enter">
        <div className="flex flex-col items-start gap-gutter-md">
          <div className="flex items-center gap-gutter-md">
            <div
              className="w-14 h-14 rounded-xl bg-brand-indigo flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <LightbulbIcon className="w-8 h-8 text-accent-lime" strokeWidth={2.1} />
            </div>
            <span className="text-lg font-bold text-on-surface tracking-tight">
              Lumo
            </span>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            <h1 className="text-[28px] leading-[34px] tracking-[-0.3px] font-bold text-on-surface text-balance">
              Maîtrise l&apos;anglais de tes cours et examens
            </h1>
            <p className="text-base leading-6 text-dim-text text-pretty">
              Des leçons courtes de 5 minutes, conçues pour réviser même sans connexion.
            </p>
          </div>
        </div>

        <Card
          variant="brand"
          className="flex flex-col gap-gutter-md p-gutter-lg"
          aria-label="Essai rapide d’une question"
        >
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="text-base font-semibold text-brand-muted">
              Essaie 1 mot maintenant
            </span>
            {speechOk && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  speakEnglish(ONBOARDING_MICRO_DEMO.termEn);
                }}
                aria-label={`Écouter ${ONBOARDING_MICRO_DEMO.termEn} en anglais`}
                className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-md rounded-full bg-surface text-on-surface border border-border-interactive/60 text-base font-semibold whitespace-nowrap shrink-0 transition-colors hover:border-accent-lime focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime"
              >
                <VolumeIcon className="w-5 h-5 text-accent-lime shrink-0" />
                <span>Écouter</span>
              </button>
            )}
          </div>

          <p className="text-2xl font-bold text-on-brand-indigo tracking-tight">
            {ONBOARDING_MICRO_DEMO.termEn}
          </p>

          <div
            className="flex flex-col gap-gutter-xs"
            role="group"
            aria-label={`Traduction de ${ONBOARDING_MICRO_DEMO.termEn}`}
          >
            {ONBOARDING_MICRO_DEMO.choices.map((choice) => {
              const isSelected = selectedChoiceId === choice.id;
              const isCorrect = isSelected && choice.isCorrect;
              const isWrong = isSelected && !choice.isCorrect;

              return (
                <button
                  key={choice.id}
                  type="button"
                  onClick={() => handlePickChoice(choice.id, choice.isCorrect)}
                  aria-pressed={isSelected}
                  className={[
                    'w-full min-h-[48px] px-gutter-lg py-gutter-sm rounded-lg flex items-center justify-between gap-gutter-sm text-left text-base font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime',
                    isCorrect
                      ? 'bg-success-surface text-on-success-surface border-2 border-success'
                      : isWrong
                        ? 'bg-error-surface text-on-error-surface border-2 border-error'
                        : 'bg-surface text-on-surface border border-border-interactive/60 hover:border-accent-lime',
                  ].join(' ')}
                >
                  <span>{choice.label}</span>
                  {isCorrect && (
                    <span className="inline-flex items-center gap-gutter-xs text-success shrink-0">
                      <CheckIcon className="w-5 h-5" />
                      <span>Correct</span>
                    </span>
                  )}
                  {isWrong && (
                    <span className="inline-flex items-center gap-gutter-xs text-error shrink-0">
                      <CloseIcon className="w-5 h-5" />
                      <span>Réessaie</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {answeredCorrectly && (
            <p className="text-base text-on-brand-indigo leading-6" role="status">
              Bravo ! {ONBOARDING_MICRO_DEMO.contextHint}
            </p>
          )}
          {answeredWrongly && (
            <p className="text-base text-brand-muted leading-6" role="status">
              Pas tout à fait. Touche une autre réponse pour vérifier.
            </p>
          )}
        </Card>
      </main>

      <footer className="flex flex-col items-center gap-gutter-sm pb-gutter-xs">
        <PrimaryButton
          onClick={() => {
            playTapSound();
            navigate('/onboarding/filiere');
          }}
        >
          {answeredCorrectly ? 'Continuer — choisir ma filière' : 'Personnaliser mon parcours'}
        </PrimaryButton>
        <p className="text-base text-dim-text text-center leading-6">
          Gratuit pour commencer · Sans pub · Hors ligne
        </p>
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

  const infoHighlight = getTrackHighlight('informatique');
  const generalHighlight = getTrackHighlight('anglais-general');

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
    <div className="min-h-screen flex flex-col justify-between gap-gutter-lg bg-surface text-on-surface max-w-lg mx-auto px-page-margin py-gutter-xl">
      <OnboardingProgress step={2} />

      <main className="flex-1 flex flex-col gap-gutter-lg pt-gutter-sm animate-lumo-enter">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="text-[28px] leading-[34px] tracking-[-0.3px] font-bold text-on-surface text-balance">
            Quelle filière veux-tu préparer ?
          </h1>
          <p className="text-base leading-6 text-dim-text">
            L’anglais général reste gratuit et accessible à tout moment.
          </p>
        </div>

        <div
          className="flex flex-col gap-gutter-md"
          role="radiogroup"
          aria-label="Choix de la filière"
        >
          <SelectableCard
            title="Informatique"
            description={`${infoHighlight.summary} · ${infoHighlight.themes.join(', ')}`}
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
            description={`${generalHighlight.summary} · ${generalHighlight.themes.join(', ')}`}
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
                  <span className="text-base text-warning font-semibold">
                    · {profile.notifiedTracks.includes('sante') ? 'Inscrit' : 'Bientôt'}
                  </span>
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
                  <span className="text-base text-warning font-semibold">
                    · {profile.notifiedTracks.includes('finance') ? 'Inscrit' : 'Bientôt'}
                  </span>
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
  bars: 1 | 2 | 3;
}> = [
  {id: 'debutant', title: 'Débutant', bars: 1},
  {id: 'intermediaire', title: 'Intermédiaire', bars: 2},
  {id: 'avance', title: 'Avancé', bars: 3},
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
    <div className="min-h-screen flex flex-col justify-between gap-gutter-lg bg-surface text-on-surface max-w-lg mx-auto px-page-margin py-gutter-xl">
      <OnboardingProgress step={3} />

      <main className="flex-1 flex flex-col gap-gutter-lg pt-gutter-sm animate-lumo-enter">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="text-[28px] leading-[34px] tracking-[-0.3px] font-bold text-on-surface text-balance">
            Où en es-tu en anglais ?
          </h1>
          <p className="text-base leading-6 text-dim-text">
            On adapte tes rappels pour ne pas perdre de temps sur ce que tu sais déjà.
          </p>
        </div>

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
                description={getLevelAdaptation(option.id)}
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

  const roadmap = buildOnboardingRoadmap({
    track: savedTrack,
    level: savedLevel,
    dailyGoal: selectedGoal,
  });
  const trackName = TRACK_LABELS[savedTrack ?? 'anglais-general'];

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
    <div className="min-h-screen flex flex-col justify-between gap-gutter-md bg-surface text-on-surface max-w-lg mx-auto px-page-margin py-gutter-lg">
      <OnboardingProgress step={4} />

      <main className="flex-1 flex flex-col gap-gutter-md pt-gutter-xs animate-lumo-enter">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="text-[28px] leading-[34px] tracking-[-0.3px] font-bold text-on-surface text-balance">
            Ton rythme au quotidien
          </h1>
          <p className="text-base leading-6 text-dim-text">
            Choisis un objectif réaliste que tu peux tenir chaque jour.
          </p>
        </div>

        <div
          className="flex flex-col gap-gutter-sm"
          role="radiogroup"
          aria-label="Objectif quotidien en minutes"
        >
          {([1, 2, 3] as const).map((goalId) => {
            const meta = getDailyGoalMeta(goalId);
            const subtitle = `${meta.subtitle.charAt(0).toLowerCase()}${meta.subtitle.slice(1)}`;
            return (
              <SelectableCard
                key={goalId}
                title={`${meta.minutesPerDay} min / jour · ${meta.label}`}
                description={`Environ ${meta.wordsPerDay} mots par jour — ${subtitle}`}
                selected={selectedGoal === goalId}
                onClick={() => {
                  playSelectSound();
                  setSelectedGoal(goalId);
                }}
              />
            );
          })}
        </div>

        <Card
          variant="brand"
          className="flex flex-col gap-gutter-md"
          aria-live="polite"
          aria-label="Ton plan personnalisé"
        >
          <div className="flex items-center gap-gutter-sm">
            <CheckCircleIcon className="w-5 h-5 text-accent-lime shrink-0" />
            <h2 className="text-lg font-bold text-on-brand-indigo">
              Ton plan · {trackName}
            </h2>
          </div>

          <p className="text-base text-brand-muted leading-6">
            {roadmap.levelAdaptation}
          </p>

          <dl className="grid grid-cols-3 gap-gutter-sm pt-gutter-xs border-t border-border-interactive/30">
            <div className="flex flex-col gap-gutter-xs">
              <dt className="text-sm text-brand-muted leading-5">Rythme</dt>
              <dd className="text-lg font-bold text-accent-lime tabular-nums">
                {roadmap.wordsPerDay} mots/j
              </dd>
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <dt className="text-sm text-brand-muted leading-5">Base gratuite</dt>
              <dd className="text-lg font-bold text-on-brand-indigo tabular-nums">
                ~{roadmap.daysToFinishGeneral} jours
              </dd>
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <dt className="text-sm text-brand-muted leading-5">Filière Plus</dt>
              <dd className="text-lg font-bold text-on-brand-indigo tabular-nums">
                {roadmap.fieldWordsWaiting} mots
              </dd>
            </div>
          </dl>

          <p className="text-base text-brand-muted leading-6">
            Tu démarres avec les {roadmap.generalWordsTotal} mots d’anglais général offerts, même hors ligne.
          </p>
        </Card>
      </main>

      <footer className="flex flex-col items-center gap-gutter-sm pt-gutter-sm">
        <PrimaryButton
          disabled={!selectedGoal}
          loading={saving}
          loadingLabel="Enregistrement…"
          onClick={handleFinish}
        >
          Lancer mon parcours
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
