import {useEffect, useState, type FormEvent} from 'react';
import {APP_CONFIG, formatFcfa} from '../config/appConfig';
import {getPendingPayment, getWeeklyPriceLabel} from '../config/paywall';
import {getPaymentStatusDisplay} from '../config/payment';
import {
  buildTrialRecapLine,
  countWordsSeenDuringTrial,
  getTrialCountdown,
  getTrialWindowMs,
  isActiveTrial,
  isTrialEnded,
  readTrialMeta,
} from '../config/trial';
import {useSrsStore} from '../data/srsStore';
import {
  disablePreviewBypass,
  disconnectDeviceAndRetry,
  logout,
  refreshDevices,
  resetUserPointsAndProgress,
  setLocalRemoteProfileCache,
  useAuth,
} from '../data/authStore';
import {
  TRACK_LABELS,
  updateProfile,
  useProfile,
  type DailyGoal,
  type LevelId,
  type ThemeMode,
  type TrackId,
} from '../data/profileStore';
import {
  dailyGoalToMinutes,
  mapTrackToFiliere,
  saveRemoteProfile,
} from '../services/accountService';
import {getPlanLabel} from '../services/subscriptionService';
import {
  AlertCircleIcon,
  BottomSheet,
  Card,
  ChevronRightIcon,
  Chip,
  ClockIcon,
  CloseIcon,
  MoonIcon,
  PrimaryButton,
  RefreshIcon,
  SecondaryButton,
  SelectableCard,
  SparklesIcon,
  SunIcon,
  TextButton,
  Toast,
  VolumeIcon,
  playSelectSound,
  playTapSound,
} from '../ui';
import {AppShell} from './AppShell';
import {LumoPlusSheet} from './LumoPlusSheet';

const LEVEL_LABELS: Record<LevelId, string> = {
  debutant: 'Débutant',
  intermediaire: 'Intermédiaire',
  avance: 'Avancé',
};

const LEVEL_DESCRIPTIONS: Record<LevelId, string> = {
  debutant: 'Je découvre',
  intermediaire: "J'ai les bases",
  avance: "Je veux m'entraîner à fond",
};

export function ProfilScreen() {
  const profile = useProfile();
  const auth = useAuth();
  const srs = useSrsStore();
  const [trackSheetOpen, setTrackSheetOpen] = useState(false);
  const [goalSheetOpen, setGoalSheetOpen] = useState(false);
  const [levelSheetOpen, setLevelSheetOpen] = useState(false);
  const [plusSheetOpen, setPlusSheetOpen] = useState(false);
  const [devicesSheetOpen, setDevicesSheetOpen] = useState(false);
  const [nameSheetOpen, setNameSheetOpen] = useState(false);
  const [resetSheetOpen, setResetSheetOpen] = useState(false);
  const [resettingPoints, setResettingPoints] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [prenomDraft, setPrenomDraft] = useState(auth.remoteProfile?.prenom ?? '');
  const [savingName, setSavingName] = useState(false);
  const [busyDeviceId, setBusyDeviceId] = useState<string | null>(null);
  const [accountMessage, setAccountMessage] = useState<string | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [plusToastVisible, setPlusToastVisible] = useState(false);

  useEffect(() => {
    if (!plusToastVisible) {
      return;
    }
    const timer = window.setTimeout(() => setPlusToastVisible(false), 4000);
    return () => window.clearTimeout(timer);
  }, [plusToastVisible]);

  useEffect(() => {
    if (!accountMessage) {
      return;
    }
    const timer = window.setTimeout(() => setAccountMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [accountMessage]);

  const currentTrack: TrackId = profile.track ?? 'informatique';
  const currentLevel = profile.level ?? 'debutant';
  const currentTrackLabel = TRACK_LABELS[currentTrack];
  const goalMinutes = dailyGoalToMinutes(profile.dailyGoal);
  const goalText = `${goalMinutes} min / jour`;
  const pendingPayment = !auth.subscription.isActive ? getPendingPayment(auth.payments) : null;
  const latestPayment = auth.payments[0] ?? null;
  const latestRejectedPayment =
    !auth.subscription.isActive && !pendingPayment && latestPayment?.status === 'rejeté'
      ? latestPayment
      : null;
  const latestConfirmedPayment =
    auth.subscription.isActive && latestPayment?.status === 'confirmé'
      ? latestPayment
      : null;
  const trialActive = isActiveTrial(auth.subscription);
  const trialCountdown = trialActive ? getTrialCountdown(auth.subscription.expiresAt) : null;
  const endedTrial = !auth.subscription.isActive && !pendingPayment && isTrialEnded(auth.subscription);
  const trialEnded =
    !auth.subscription.isActive && !pendingPayment && auth.subscription.status === 'expiré';
  const trialMeta = readTrialMeta();
  const trialRecapLine = endedTrial
    ? buildTrialRecapLine(
        countWordsSeenDuringTrial(
          srs.history,
          getTrialWindowMs({
            expiresAtIso: auth.subscription.expiresAt,
            startedAtMs: trialMeta.startedAtMs,
            trialDays: trialMeta.trialDays,
          }),
        ),
        trialMeta.trialDays,
      )
    : null;
  const weeklyPriceLabel = getWeeklyPriceLabel();

  const syncProfileField = async (patch: {
    filiere?: ReturnType<typeof mapTrackToFiliere>;
    niveau?: LevelId;
    objectif_minutes?: 5 | 10 | 15;
    prenom?: string;
  }) => {
    if (!auth.user) {
      return;
    }
    const res = await saveRemoteProfile(auth.user.id, patch);
    if (res.ok && res.data) {
      setLocalRemoteProfileCache(res.data);
    }
  };

  const handleSelectTrack = (track: TrackId) => {
    playSelectSound();
    updateProfile({track});
    void syncProfileField({filiere: mapTrackToFiliere(track)});
    setTrackSheetOpen(false);
  };

  const handleSelectGoal = (goal: DailyGoal) => {
    playSelectSound();
    updateProfile({dailyGoal: goal});
    void syncProfileField({objectif_minutes: dailyGoalToMinutes(goal)});
    setGoalSheetOpen(false);
  };

  const handleSelectLevel = (level: LevelId) => {
    playSelectSound();
    updateProfile({level});
    void syncProfileField({niveau: level});
    setLevelSheetOpen(false);
  };

  const handleSelectTheme = (theme: ThemeMode) => {
    playSelectSound();
    updateProfile({theme});
  };

  const handleSaveName = async (event: FormEvent) => {
    event.preventDefault();
    if (!auth.user) {
      return;
    }
    playTapSound();
    setAccountError(null);
    setSavingName(true);
    try {
      const res = await saveRemoteProfile(auth.user.id, {prenom: prenomDraft});
      if (!res.ok) {
        setAccountError(res.error ?? 'Impossible d’enregistrer ton prénom.');
        return;
      }
      if (res.data) {
        setLocalRemoteProfileCache(res.data);
      }
      setNameSheetOpen(false);
      setAccountMessage('Prénom mis à jour.');
    } finally {
      setSavingName(false);
    }
  };

  const handleOpenDevices = () => {
    playTapSound();
    setAccountError(null);
    setDevicesSheetOpen(true);
    void refreshDevices();
  };

  const handleRemoveDevice = async (deviceId: string) => {
    playTapSound();
    setAccountError(null);
    setBusyDeviceId(deviceId);
    try {
      const res = await disconnectDeviceAndRetry(deviceId);
      if (!res.ok) {
        setAccountError(res.error ?? 'Impossible de retirer cet appareil.');
      } else {
        setAccountMessage('Appareil retiré.');
      }
    } finally {
      setBusyDeviceId(null);
    }
  };

  const handleConfirmResetPoints = async () => {
    playTapSound();
    setResetError(null);
    setResettingPoints(true);
    try {
      const res = await resetUserPointsAndProgress();
      if (!res.ok) {
        setResetError(res.error ?? 'Impossible de remettre tes points à zéro.');
        return;
      }
      setResetSheetOpen(false);
      setAccountMessage('Tes points et ta progression sont remis à zéro.');
    } finally {
      setResettingPoints(false);
    }
  };

  return (
    <AppShell activeTab="profil">
      <h1 className="text-[28px] leading-[34px] font-bold text-on-surface">
        Profil
      </h1>

      {plusToastVisible && (
        <Toast
          tone="success"
          label="Lumo Plus"
          title="Lumo Plus activé ! Tous les modules sont débloqués."
          onDismiss={() => setPlusToastVisible(false)}
        />
      )}

      {accountMessage && (
        <Toast
          tone="success"
          title={accountMessage}
          onDismiss={() => setAccountMessage(null)}
        />
      )}

      <section aria-label="Compte et appareils" className="flex flex-col gap-gutter-sm">
        <h2 className="text-lg font-bold text-dim-text">Compte et appareils</h2>

        <Card variant="base" className="p-0 overflow-hidden divide-y divide-border-interactive/30">
          {auth.user ? (
            <>
              <div className="flex items-center justify-between gap-gutter-md min-h-[52px] px-gutter-lg py-gutter-md">
                <span className="text-base text-on-card">E-mail</span>
                <span className="text-base font-medium text-dim-text truncate max-w-[60%]">
                  {auth.user.email}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setPrenomDraft(auth.remoteProfile?.prenom ?? '');
                  setAccountError(null);
                  setNameSheetOpen(true);
                }}
                className="w-full flex items-center justify-between gap-gutter-md min-h-[52px] px-gutter-lg py-gutter-md text-left hover:bg-surface/60 transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-lime"
              >
                <span className="text-base text-on-card">Prénom</span>
                <span className="inline-flex items-center gap-gutter-sm text-base font-medium text-dim-text">
                  <span>{auth.remoteProfile?.prenom || 'Ajouter'}</span>
                  <ChevronRightIcon className="w-5 h-5 shrink-0" />
                </span>
              </button>

              <button
                type="button"
                onClick={handleOpenDevices}
                className="w-full flex items-center justify-between gap-gutter-md min-h-[52px] px-gutter-lg py-gutter-md text-left hover:bg-surface/60 transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-lime"
              >
                <span className="text-base text-on-card">Appareils liés</span>
                <span className="inline-flex items-center gap-gutter-sm text-base font-medium text-dim-text tabular-nums">
                  <span>
                    {auth.devices.length} / {auth.maxDevices}
                  </span>
                  <ChevronRightIcon className="w-5 h-5 shrink-0" />
                </span>
              </button>

              <div className="px-gutter-lg py-gutter-md flex justify-end">
                <TextButton
                  tone="danger"
                  onClick={() => {
                    playTapSound();
                    void logout();
                  }}
                >
                  Se déconnecter
                </TextButton>
              </div>
            </>
          ) : (
            <div className="px-gutter-lg py-gutter-md flex flex-col gap-gutter-sm">
              <p className="text-base text-dim-text leading-6">
                Mode aperçu actif (non connecté à un compte Supabase).
              </p>
              <SecondaryButton
                onClick={() => {
                  playTapSound();
                  disablePreviewBypass();
                }}
              >
                Aller à l’écran de connexion
              </SecondaryButton>
            </div>
          )}
        </Card>
      </section>

      <section aria-label="Mon profil" className="flex flex-col gap-gutter-sm">
        <h2 className="text-lg font-bold text-dim-text">Mon profil</h2>

        <Card variant="base" className="p-0 overflow-hidden divide-y divide-border-interactive/30">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              setTrackSheetOpen(true);
            }}
            className="w-full flex items-center justify-between gap-gutter-md min-h-[52px] px-gutter-lg py-gutter-md text-left hover:bg-surface/60 transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-lime"
          >
            <span className="text-base text-on-card">Filière</span>
            <span className="inline-flex items-center gap-gutter-sm text-base font-medium text-dim-text">
              <span>{currentTrackLabel}</span>
              <ChevronRightIcon className="w-5 h-5 shrink-0" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              setLevelSheetOpen(true);
            }}
            className="w-full flex items-center justify-between gap-gutter-md min-h-[52px] px-gutter-lg py-gutter-md text-left hover:bg-surface/60 transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-lime"
          >
            <span className="text-base text-on-card">Niveau</span>
            <span className="inline-flex items-center gap-gutter-sm text-base font-medium text-dim-text">
              <span>{LEVEL_LABELS[currentLevel]}</span>
              <ChevronRightIcon className="w-5 h-5 shrink-0" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              setGoalSheetOpen(true);
            }}
            className="w-full flex items-center justify-between gap-gutter-md min-h-[52px] px-gutter-lg py-gutter-md text-left hover:bg-surface/60 transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-lime"
          >
            <span className="text-base text-on-card">Objectif du jour</span>
            <span className="inline-flex items-center gap-gutter-sm text-base font-medium text-dim-text tabular-nums">
              <span>{goalText}</span>
              <ChevronRightIcon className="w-5 h-5 shrink-0" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              setResetError(null);
              setResetSheetOpen(true);
            }}
            className="w-full flex items-center justify-between gap-gutter-md min-h-[52px] px-gutter-lg py-gutter-md text-left hover:bg-surface/60 transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-lime"
          >
            <span className="inline-flex items-center gap-gutter-sm text-base font-medium text-error">
              <RefreshIcon className="w-5 h-5 shrink-0" />
              <span>Remettre mes points à zéro</span>
            </span>
            <ChevronRightIcon className="w-5 h-5 text-dim-text shrink-0" />
          </button>
        </Card>
      </section>

      <section aria-label="Apparence et sensations" className="flex flex-col gap-gutter-sm">
        <h2 className="text-lg font-bold text-dim-text">Apparence et sensations</h2>

        <Card variant="base" className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-sm">
            <span className="text-base font-medium text-on-card">Mode d&apos;affichage</span>
            <div className="grid grid-cols-2 gap-gutter-sm" role="radiogroup" aria-label="Mode d'affichage">
              <button
                type="button"
                role="radio"
                aria-checked={profile.theme === 'dark'}
                onClick={() => handleSelectTheme('dark')}
                className={[
                  'min-h-[48px] px-gutter-md rounded-lg flex items-center justify-center gap-gutter-sm text-base font-semibold transition-[transform,background-color,border-color] duration-150 ease-out active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime',
                  profile.theme === 'dark'
                    ? 'bg-brand-indigo text-on-brand-indigo border-2 border-accent-lime'
                    : 'bg-surface text-on-surface border border-border-interactive',
                ].join(' ')}
              >
                <MoonIcon className="w-5 h-5 shrink-0" />
                <span>Mode sombre</span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={profile.theme === 'light'}
                onClick={() => handleSelectTheme('light')}
                className={[
                  'min-h-[48px] px-gutter-md rounded-lg flex items-center justify-center gap-gutter-sm text-base font-semibold transition-[transform,background-color,border-color] duration-150 ease-out active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime',
                  profile.theme === 'light'
                    ? 'bg-brand-indigo text-on-brand-indigo border-2 border-accent-lime'
                    : 'bg-surface text-on-surface border border-border-interactive',
                ].join(' ')}
              >
                <SunIcon className="w-5 h-5 shrink-0" />
                <span>Mode journée</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={profile.soundEnabled}
            onClick={() => {
              const next = !profile.soundEnabled;
              updateProfile({soundEnabled: next});
              if (next) {
                playSelectSound();
              }
            }}
            className="w-full flex items-center justify-between gap-gutter-md min-h-[48px] pt-gutter-sm border-t border-border-interactive/30 text-left rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime"
          >
            <span className="inline-flex items-center gap-gutter-sm text-base text-on-card">
              <VolumeIcon className="w-5 h-5 text-dim-text shrink-0" />
              <span>Sons et effets tactiles</span>
            </span>
            <span
              className={[
                'relative inline-flex items-center w-14 h-8 rounded-full transition-colors duration-150 shrink-0 p-1',
                profile.soundEnabled
                  ? 'bg-accent-lime'
                  : 'bg-surface border border-border-interactive',
              ].join(' ')}
              aria-hidden="true"
            >
              <span
                className={[
                  'w-6 h-6 rounded-full transition-transform duration-150',
                  profile.soundEnabled
                    ? 'bg-on-accent-lime translate-x-6'
                    : 'bg-dim-text translate-x-0',
                ].join(' ')}
              />
            </span>
          </button>
        </Card>
      </section>

      <section aria-label="Abonnement" className="flex flex-col gap-gutter-sm">
        <h2 className="text-lg font-bold text-dim-text">Abonnement</h2>

        <Card variant="base" className="flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-md flex-wrap">
            <span className="text-lg font-bold text-on-card">Statut</span>
            <Chip
              variant={
                auth.subscription.isActive
                  ? 'accent'
                  : pendingPayment
                    ? 'warning'
                    : 'default'
              }
            >
              {auth.subscription.isActive
                ? `Lumo Plus · ${getPlanLabel(auth.subscription.plan)}`
                : pendingPayment
                  ? 'En attente de vérification'
                  : trialEnded
                    ? 'Accès terminé'
                    : `Gratuit · ${APP_CONFIG.generalEnglishModule.label}`}
            </Chip>
          </div>

          {latestConfirmedPayment && (
            <p className="text-base font-semibold text-success leading-6">
              Paiement confirmé, Lumo Plus est activé
            </p>
          )}

          {trialCountdown && trialCountdown.active && (
            <p className="text-base font-semibold text-accent-text leading-6 tabular-nums">
              {trialCountdown.label}
            </p>
          )}

          {auth.subscription.isActive && auth.subscription.expiresAt && (
            <p className="text-base text-dim-text leading-6">
              Actif jusqu’au{' '}
              {new Date(auth.subscription.expiresAt).toLocaleDateString('fr-FR', {
                day: '2-digit',
                month: 'long',
                year: 'numeric',
              })}
              {auth.subscription.fromGraceCache ? ' (vérifié hors ligne)' : ''}
            </p>
          )}

          {pendingPayment ? (
            <>
              <div className="flex items-start gap-gutter-sm text-base text-on-card leading-6">
                <ClockIcon className="w-5 h-5 text-warning shrink-0 mt-0.5" />
                <p>
                  En attente de vérification — {getPlanLabel(pendingPayment.plan)} ({formatFcfa(pendingPayment.montant)}).
                </p>
              </div>
              <SecondaryButton
                onClick={() => {
                  playTapSound();
                  setPlusSheetOpen(true);
                }}
              >
                Voir le statut / envoyer la preuve
              </SecondaryButton>
            </>
          ) : !auth.subscription.isActive ? (
            <>
              {latestRejectedPayment && (() => {
                const statusDisplay = getPaymentStatusDisplay(latestRejectedPayment);
                return (
                  <p className="text-base font-semibold text-error leading-6" role="alert">
                    {statusDisplay.label}
                    {statusDisplay.reason ? ` : ${statusDisplay.reason}` : ''}
                  </p>
                );
              })()}
              {trialEnded && (
                <p className="text-base text-dim-text leading-6">
                  {trialRecapLine ?? 'Ton accès Lumo Plus est terminé.'}
                </p>
              )}
              <PrimaryButton
                onClick={() => {
                  playTapSound();
                  setPlusSheetOpen(true);
                }}
                icon={<SparklesIcon className="w-5 h-5 shrink-0" />}
              >
                {trialEnded ? 'Renouveler Lumo Plus' : `Aller à Plus · ${weeklyPriceLabel}`}
              </PrimaryButton>
            </>
          ) : (
            <SecondaryButton
              onClick={() => {
                playTapSound();
                setPlusSheetOpen(true);
              }}
            >
              Gérer / prolonger Lumo Plus
            </SecondaryButton>
          )}
        </Card>
      </section>

      <section aria-label="Données et mises à jour" className="flex flex-col gap-gutter-sm">
        <h2 className="text-lg font-bold text-dim-text">Données et mises à jour</h2>

        <Card variant="base" className="flex flex-col gap-gutter-sm">
          <button
            type="button"
            role="switch"
            aria-checked={profile.updateMode === 'auto'}
            onClick={() => {
              playTapSound();
              updateProfile({
                updateMode: profile.updateMode === 'auto' ? 'wifi' : 'auto',
              });
            }}
            className="w-full flex items-center justify-between gap-gutter-md min-h-[48px] text-left rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime"
          >
            <span className="text-base font-medium text-on-card">
              Mises à jour automatiques (Wi-Fi et données mobiles)
            </span>
            <span
              className={[
                'relative inline-flex items-center w-14 h-8 rounded-full transition-colors duration-150 shrink-0 p-1',
                profile.updateMode === 'auto'
                  ? 'bg-accent-lime'
                  : 'bg-surface border border-border-interactive',
              ].join(' ')}
              aria-hidden="true"
            >
              <span
                className={[
                  'w-6 h-6 rounded-full transition-transform duration-150',
                  profile.updateMode === 'auto'
                    ? 'bg-on-accent-lime translate-x-6'
                    : 'bg-dim-text translate-x-0',
                ].join(' ')}
              />
            </span>
          </button>
          <p className="text-base text-dim-text leading-6">
            {profile.updateMode === 'auto'
              ? 'Activé : les mises à jour se lancent automatiquement en Wi-Fi comme avec ton forfait mobile.'
              : 'Désactivé : mises à jour uniquement en Wi-Fi.'}
          </p>
        </Card>
      </section>

      <section aria-label="À propos" className="flex flex-col gap-gutter-sm">
        <h2 className="text-lg font-bold text-dim-text">À propos</h2>

        <Card variant="base" className="p-0 overflow-hidden">
          <div className="flex items-center justify-between gap-gutter-md min-h-[52px] px-gutter-lg py-gutter-md">
            <span className="text-base text-on-card">Version</span>
            <span className="text-base font-medium text-dim-text tabular-nums">
              {__APP_VERSION__}
            </span>
          </div>
        </Card>
      </section>

      <p className="text-base font-medium text-dim-text text-center text-pretty px-gutter-sm">
        {APP_CONFIG.legal.disclaimerText}
      </p>

      <BottomSheet
        open={goalSheetOpen}
        title="Objectif du jour"
        onClose={() => setGoalSheetOpen(false)}
      >
        <div className="flex flex-col gap-gutter-md" role="radiogroup" aria-label="Objectif du jour">
          <SelectableCard
            title="5 minutes / jour"
            badge={<Chip variant="default">Tranquille</Chip>}
            description="Pour garder l’habitude sans pression"
            selected={profile.dailyGoal === 1}
            onClick={() => handleSelectGoal(1)}
          />
          <SelectableCard
            title="10 minutes / jour"
            badge={
              <Chip variant="brand" className="text-accent-lime">
                Régulier
              </Chip>
            }
            description="Le rythme recommandé"
            selected={profile.dailyGoal === 2}
            onClick={() => handleSelectGoal(2)}
          />
          <SelectableCard
            title="15 minutes / jour"
            badge={<Chip variant="accent">Sérieux</Chip>}
            description="Pour progresser vite avant les examens"
            selected={profile.dailyGoal === 3}
            onClick={() => handleSelectGoal(3)}
          />
        </div>
      </BottomSheet>

      <BottomSheet
        open={nameSheetOpen}
        title="Ton prénom"
        onClose={() => setNameSheetOpen(false)}
      >
        <form onSubmit={handleSaveName} className="flex flex-col gap-gutter-md" noValidate>
          {accountError && (
            <Card variant="error" className="flex items-start gap-gutter-sm" role="alert">
              <AlertCircleIcon className="w-5 h-5 text-error shrink-0 mt-0.5" />
              <p className="text-base text-on-error-surface">{accountError}</p>
            </Card>
          )}
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="profil-prenom" className="text-base font-semibold text-on-card">
              Prénom affiché
            </label>
            <input
              id="profil-prenom"
              type="text"
              maxLength={80}
              value={prenomDraft}
              onChange={(e) => setPrenomDraft(e.target.value)}
              placeholder="Ex. Kévin"
              className="w-full min-h-[48px] px-gutter-md rounded-md bg-surface text-on-surface border border-border-interactive text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime"
            />
          </div>
          <PrimaryButton type="submit" loading={savingName} loadingLabel="Enregistrement…">
            Enregistrer
          </PrimaryButton>
        </form>
      </BottomSheet>

      <BottomSheet
        open={devicesSheetOpen}
        title={`Appareils liés (${auth.devices.length} / ${auth.maxDevices})`}
        onClose={() => setDevicesSheetOpen(false)}
      >
        <div className="flex flex-col gap-gutter-md">
          <p className="text-base text-dim-text leading-6">
            Un compte Lumo peut être utilisé sur {auth.maxDevices} appareils au maximum.
          </p>

          {accountError && (
            <Card variant="error" className="flex items-start gap-gutter-sm" role="alert">
              <AlertCircleIcon className="w-5 h-5 text-error shrink-0 mt-0.5" />
              <p className="text-base text-on-error-surface">{accountError}</p>
            </Card>
          )}

          {auth.devices.length === 0 ? (
            <p className="text-base text-dim-text">Aucun appareil enregistré.</p>
          ) : (
            auth.devices.map((device) => {
              const isCurrent = device.device_id === auth.currentDeviceId;
              return (
                <Card
                  key={device.device_id}
                  variant="base"
                  className="flex items-center justify-between gap-gutter-md"
                >
                  <div className="flex flex-col gap-gutter-xs min-w-0">
                    <div className="flex items-center gap-gutter-sm flex-wrap">
                      <span className="text-base font-bold text-on-card truncate">
                        {device.label || 'Appareil'}
                      </span>
                      {isCurrent && <Chip variant="accent">Cet appareil</Chip>}
                    </div>
                    <span className="text-base text-dim-text">
                      {new Date(device.derniere_connexion).toLocaleDateString('fr-FR', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  {!isCurrent && (
                    <SecondaryButton
                      fullWidth={false}
                      loading={busyDeviceId === device.device_id}
                      loadingLabel="…"
                      onClick={() => handleRemoveDevice(device.device_id)}
                      icon={<CloseIcon className="w-4 h-4 shrink-0" />}
                    >
                      Retirer
                    </SecondaryButton>
                  )}
                </Card>
              );
            })
          )}
        </div>
      </BottomSheet>

      <BottomSheet
        open={trackSheetOpen}
        title="Choisir ton parcours d'anglais"
        onClose={() => setTrackSheetOpen(false)}
      >
        <div className="flex flex-col gap-gutter-md" role="radiogroup" aria-label="Filière">
          <SelectableCard
            title="Anglais · Informatique"
            description="Apprends l'anglais tech et ton cours d'info en même temps"
            selected={currentTrack === 'informatique'}
            onClick={() => handleSelectTrack('informatique')}
          />
          <SelectableCard
            title="Anglais général"
            description="Façon Duolingo : université, quotidien, travail"
            selected={currentTrack === 'anglais-general'}
            onClick={() => handleSelectTrack('anglais-general')}
          />
        </div>
      </BottomSheet>

      <BottomSheet
        open={levelSheetOpen}
        title={`Niveau en ${currentTrackLabel.toLowerCase()}`}
        onClose={() => setLevelSheetOpen(false)}
      >
        <div className="flex flex-col gap-gutter-md" role="radiogroup" aria-label="Niveau">
          {(['debutant', 'intermediaire', 'avance'] as const).map((lvl) => (
            <SelectableCard
              key={lvl}
              title={LEVEL_LABELS[lvl]}
              description={LEVEL_DESCRIPTIONS[lvl]}
              selected={currentLevel === lvl}
              onClick={() => handleSelectLevel(lvl)}
            />
          ))}
        </div>
      </BottomSheet>

      <BottomSheet
        open={resetSheetOpen}
        title="Remettre mes points à zéro ?"
        onClose={() => {
          if (!resettingPoints) {
            setResetSheetOpen(false);
          }
        }}
      >
        <div className="flex flex-col gap-gutter-md">
          <p className="text-base text-dim-text leading-6 text-pretty">
            Ton XP, ta série, ton niveau et tes mots à revoir repartiront à zéro. Ton compte et ton abonnement ne changent pas.
          </p>

          {resetError && (
            <Card variant="error" className="flex items-start gap-gutter-sm" role="alert">
              <AlertCircleIcon className="w-5 h-5 text-error shrink-0 mt-0.5" />
              <p className="text-base text-on-error-surface">{resetError}</p>
            </Card>
          )}

          <div className="flex flex-col gap-gutter-sm">
            <SecondaryButton
              loading={resettingPoints}
              loadingLabel="Remise à zéro…"
              onClick={() => void handleConfirmResetPoints()}
              className="border-error text-error"
            >
              Oui, tout remettre à zéro
            </SecondaryButton>
            <TextButton
              disabled={resettingPoints}
              onClick={() => {
                playTapSound();
                setResetSheetOpen(false);
              }}
            >
              Annuler
            </TextButton>
          </div>
        </div>
      </BottomSheet>

      <LumoPlusSheet
        open={plusSheetOpen}
        onClose={() => setPlusSheetOpen(false)}
        onActivated={() => setPlusToastVisible(true)}
        trigger={trialEnded ? 'trial_ended' : 'account'}
      />
    </AppShell>
  );
}
