import {useEffect, useState} from 'react';
import {navigate} from '../app/router';
import {filterQuestions} from '../content/loader.js';
import {useContent} from '../content/useContent';
import {APP_CONFIG, formatFcfa} from '../config/appConfig';
import {isFreeTrack, isModuleFree} from '../config/content';
import {
  buildPaywallWording,
  countLearnedGeneralWords,
  getFieldWordsCount,
  getLowestDailyPriceFcfa,
  getPendingPayment,
  getWeeklyPriceLabel,
} from '../config/paywall';
import {getModulePreview} from '../config/previews';
import {
  buildTrialRecapLine,
  countWordsSeenDuringTrial,
  getTrialWindowMs,
  isActiveTrial,
  isTrialEnded,
  readTrialMeta,
} from '../config/trial';
import {useAuth} from '../data/authStore';
import {TRACK_LABELS, useProfile} from '../data/profileStore';
import {useProgress} from '../data/progressStore';
import {getWeakQuestionIds, useSrsStore} from '../data/srsStore';
import {getPlanLabel} from '../services/subscriptionService';
import {
  Card,
  ChevronRightIcon,
  ClockIcon,
  LockBadge,
  LockIcon,
  PrimaryButton,
  ProgressRing,
  RefreshIcon,
  SecondaryButton,
  SparklesIcon,
  Toast,
  playTapSound,
} from '../ui';
import {AppShell} from './AppShell';
import {LumoPlusSheet} from './LumoPlusSheet';

export function ParcoursScreen() {
  const profile = useProfile();
  const auth = useAuth();
  const progress = useProgress();
  const srs = useSrsStore();
  const {bundle, devMode, loading} = useContent();
  const [plusSheetOpen, setPlusSheetOpen] = useState(false);
  const [plusToastVisible, setPlusToastVisible] = useState(false);

  useEffect(() => {
    if (!plusToastVisible) {
      return;
    }
    const timer = window.setTimeout(() => setPlusToastVisible(false), 4000);
    return () => window.clearTimeout(timer);
  }, [plusToastVisible]);

  const dailyGoal = profile.dailyGoal;
  const lessonsToday = progress.lessonsToday;
  const goalUnit = dailyGoal > 1 ? 'leçons' : 'leçon';
  const activeTrackId = profile.track ?? 'informatique';
  const isGeneralTrack = isFreeTrack(activeTrackId);
  const activeTrack = bundle?.getTrack(activeTrackId);
  const trackLabel = activeTrack?.title ?? TRACK_LABELS[activeTrackId];
  const freeLessonsLimit = APP_CONFIG.freeLimits.lessonsPerDay;
  const hasDailyLimit =
    !isGeneralTrack && typeof freeLessonsLimit === 'number' && freeLessonsLimit > 0;
  const freeLessonsLeft =
    typeof freeLessonsLimit === 'number'
      ? Math.max(0, freeLessonsLimit - lessonsToday)
      : 0;
  const dailyLimitReached =
    !profile.plusActive && hasDailyLimit && lessonsToday >= freeLessonsLimit;
  const pendingPayment = !profile.plusActive ? getPendingPayment(auth.payments) : null;
  const trialActive = isActiveTrial(auth.subscription);
  const endedTrial = !profile.plusActive && !pendingPayment && isTrialEnded(auth.subscription);
  const trialEnded =
    !profile.plusActive && !pendingPayment && auth.subscription.status === 'expiré';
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
          bundle?.allQuestions,
        ),
        trialMeta.trialDays,
      )
    : null;
  const weeklyPriceLabel = getWeeklyPriceLabel();
  const paywallWording = trialEnded
    ? buildPaywallWording({
        generalWordsLearned: countLearnedGeneralWords(srs.items, bundle?.allQuestions),
        fieldWordsAvailable: getFieldWordsCount(activeTrackId, bundle?.allQuestions, devMode),
        dailyPriceFcfa: getLowestDailyPriceFcfa(),
        trackId: activeTrackId,
        trialEnded: true,
      })
    : null;
  const weakIds = getWeakQuestionIds(srs.items);
  const weakCount = bundle
    ? filterQuestions(bundle.allQuestions, {track: activeTrackId, devMode}).filter((q: any) =>
        weakIds.includes(q.id),
      ).length
    : weakIds.length;

  const openPlusSheet = () => {
    playTapSound();
    setPlusSheetOpen(true);
  };

  return (
    <AppShell activeTab="parcours">
      {plusToastVisible && (
        <Toast
          tone="success"
          label="Lumo Plus"
          title="Lumo Plus activé ! Tous les modules sont débloqués."
          onDismiss={() => setPlusToastVisible(false)}
        />
      )}

      <section aria-label="Objectif et défi du jour" className="flex flex-col gap-gutter-md">
        <Card
          variant="brand"
          className="flex flex-col gap-gutter-md"
        >
          <div className="flex items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs min-w-0">
              <h1 className="text-lg font-bold text-on-brand-indigo leading-6 tabular-nums">
                Objectif · {lessonsToday} / {dailyGoal} {goalUnit}
              </h1>
              <p className="text-base text-brand-muted tabular-nums">
                {profile.plusActive
                  ? trialActive
                    ? 'Essai gratuit actif'
                    : 'Lumo Plus actif'
                  : pendingPayment
                    ? 'En attente de vérification'
                    : trialEnded
                      ? 'Accès Lumo Plus terminé'
                      : isGeneralTrack
                        ? 'Anglais général · Gratuit sans limite'
                        : hasDailyLimit && typeof freeLessonsLimit === 'number'
                          ? dailyLimitReached
                            ? `Limite gratuite atteinte (${freeLessonsLimit} / ${freeLessonsLimit} leçons)`
                            : `${lessonsToday} / ${freeLessonsLimit} leçons gratuites aujourd’hui`
                          : 'Filière · Modules réservés à Lumo Plus'}
              </p>
            </div>

            <ProgressRing
              value={lessonsToday}
              max={dailyGoal}
              size={60}
              label={`${lessonsToday}/${dailyGoal}`}
              ariaLabel={`${lessonsToday} leçon sur ${dailyGoal} terminée`}
            />
          </div>
        </Card>

        {pendingPayment && (
          <Card variant="warning" className="flex flex-col gap-gutter-sm" role="status">
            <div className="flex items-center gap-gutter-sm">
              <ClockIcon className="w-5 h-5 text-warning shrink-0" />
              <h2 className="text-lg font-bold text-on-card">
                En attente de vérification
              </h2>
            </div>
            <p className="text-base text-on-card leading-6">
              Demande {getPlanLabel(pendingPayment.plan)} ({formatFcfa(pendingPayment.montant)}) en cours de vérification.
            </p>
            <SecondaryButton onClick={openPlusSheet}>
              Vérifier le statut
            </SecondaryButton>
          </Card>
        )}

        {trialEnded && paywallWording && (
          <Card variant="brand" className="flex flex-col gap-gutter-sm">
            <h2 className="text-lg font-bold text-on-brand-indigo">
              {paywallWording.headline}
            </h2>
            {trialRecapLine && (
              <p className="text-base font-semibold text-accent-lime leading-6 tabular-nums">
                {trialRecapLine}
              </p>
            )}
            <p className="text-base text-brand-muted leading-6 text-pretty">
              {paywallWording.body}
            </p>
            <p className="text-base font-semibold text-accent-lime tabular-nums">
              {paywallWording.priceLine}
            </p>
            <PrimaryButton
              onClick={openPlusSheet}
              icon={<SparklesIcon className="w-5 h-5 shrink-0" />}
            >
              Voir les offres Lumo Plus
            </PrimaryButton>
          </Card>
        )}

        <Card variant="brand" className="flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <span
              className="w-10 h-10 rounded-md bg-surface text-accent-text flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <ClockIcon className="w-5 h-5" />
            </span>
            <h2 className="text-lg font-bold text-on-brand-indigo leading-6 truncate">
              Défi du jour
            </h2>
          </div>

          <PrimaryButton disabled fullWidth={false}>
            Bientôt
          </PrimaryButton>
        </Card>

        {weakCount > 0 && (
          <Card variant="outlined" className="flex items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <span
                className="w-10 h-10 rounded-md bg-surface text-accent-text flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <RefreshIcon className="w-5 h-5" />
              </span>
              <h2 className="text-lg font-bold text-on-card leading-6 truncate">
                À revoir ({weakCount})
              </h2>
            </div>

            <SecondaryButton
              fullWidth={false}
              onClick={() => {
                if (dailyLimitReached) {
                  openPlusSheet();
                } else {
                  playTapSound();
                  navigate('/mistakes');
                }
              }}
            >
              {dailyLimitReached ? 'Lumo Plus' : 'Réviser'}
            </SecondaryButton>
          </Card>
        )}
      </section>

      <section aria-labelledby="parcours-heading" className="flex flex-col gap-gutter-lg">
        <div className="flex items-baseline justify-between gap-gutter-sm">
          <h2 id="parcours-heading" className="text-[28px] leading-[34px] font-bold text-on-surface">
            Parcours
          </h2>
          <p className="text-base font-medium text-dim-text truncate">
            {trackLabel}
          </p>
        </div>

        {loading && !bundle && (
          <Card variant="outlined">
            <p className="text-base text-dim-text">Chargement du parcours…</p>
          </Card>
        )}

        {activeTrack?.axes.map((axis) => {
          const completedInAxis = axis.modules.filter((mod) =>
            progress.completedModules.includes(`${axis.id}-${mod.id}`),
          ).length;

          return (
            <section
              key={axis.id}
              aria-labelledby={`axe-${axis.id}`}
              className="flex flex-col gap-gutter-md"
            >
              <div className="flex items-center justify-between gap-gutter-sm">
                <h3
                  id={`axe-${axis.id}`}
                  className="text-2xl font-bold text-on-surface leading-8"
                >
                  {axis.title}
                </h3>
                <span className="text-base font-semibold text-dim-text tabular-nums shrink-0">
                  {completedInAxis} / {axis.modules.length}
                </span>
              </div>

              <div className="flex flex-col">
                {axis.modules.map((mod, index) => {
                  const moduleRouteId = `${axis.id}-${mod.id}`;
                  const lessonPath = `/lesson/${activeTrackId}/${moduleRouteId}`;
                  const isLast = index === axis.modules.length - 1;
                  const isFree = isModuleFree(activeTrackId, axis.id, mod.id);
                  const isLocked = !profile.plusActive && !isFree;
                  const isCompleted = progress.completedModules.includes(moduleRouteId);
                  const availableCount = bundle
                    ? filterQuestions(bundle.allQuestions, {
                        track: activeTrackId,
                        axis: axis.id,
                        module: mod.id,
                        devMode,
                      }).length
                    : 0;
                  const questionsLabel = `${availableCount} ${
                    availableCount > 1 ? 'questions' : 'question'
                  }`;

                  return (
                    <div key={mod.id} className="flex gap-gutter-md">
                      <div className="flex flex-col items-center">
                        {isLocked ? (
                          <div
                            className="w-8 h-8 rounded-full bg-card text-dim-text border border-border-interactive/40 flex items-center justify-center shrink-0"
                            aria-hidden="true"
                          >
                            <LockIcon className="w-4 h-4" />
                          </div>
                        ) : (
                          <div
                            className={[
                              'w-8 h-8 rounded-full flex items-center justify-center font-bold text-base tabular-nums shrink-0',
                              index === 0 || isCompleted
                                ? 'bg-accent-lime text-on-accent-lime'
                                : 'bg-card text-on-card border border-border-interactive',
                            ].join(' ')}
                            aria-hidden="true"
                          >
                            {index + 1}
                          </div>
                        )}
                        {!isLast && (
                          <div
                            className={[
                              'w-0.5 flex-1 my-gutter-xs',
                              index === 0
                                ? 'bg-border-interactive'
                                : 'bg-border-interactive/40',
                            ].join(' ')}
                          />
                        )}
                      </div>

                      <div className={`flex-1 ${isLast ? '' : 'pb-gutter-md'}`}>
                        {isLocked ? (
                          <button
                            type="button"
                            onClick={() => {
                              playTapSound();
                              navigate(lessonPath);
                            }}
                            className="w-full min-h-[56px] text-left rounded-lg bg-card text-on-card border border-border-interactive/50 p-gutter-lg flex items-center justify-between gap-gutter-md transition-[transform,border-color,background-color] duration-150 ease-out hover:border-accent-lime active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime"
                          >
                            <div className="flex flex-col gap-gutter-xs min-w-0">
                              <h4 className="text-lg font-bold text-on-card leading-6 text-balance">
                                {mod.title}
                              </h4>
                              <p className="text-base text-dim-text tabular-nums">
                                {mod.durationMin} min ·{' '}
                                {(() => {
                                  const preview = getModulePreview(activeTrackId, axis.id, mod.id);
                                  return preview
                                    ? `${preview.wordCount} mots`
                                    : questionsLabel;
                                })()}
                              </p>
                              <div className="pt-gutter-xs">
                                <LockBadge label="Lumo Plus" />
                              </div>
                            </div>
                            <ChevronRightIcon className="w-5 h-5 text-dim-text shrink-0" />
                          </button>
                        ) : index === 0 ? (
                          <Card variant="outlined" className="flex flex-col gap-gutter-md">
                            <div className="flex flex-col gap-gutter-xs">
                              <h4 className="text-lg font-bold text-on-card leading-6 text-balance">
                                {mod.title}
                              </h4>
                              <p className="text-base text-dim-text tabular-nums">
                                {profile.plusActive || isGeneralTrack
                                  ? `${mod.durationMin} min · ${questionsLabel}${isCompleted ? ' · Terminé' : ''}`
                                  : dailyLimitReached && typeof freeLessonsLimit === 'number'
                                    ? `Limite de ${freeLessonsLimit} leçons atteinte · ${questionsLabel}`
                                    : `${mod.durationMin} min · ${questionsLabel} · Gratuit (${freeLessonsLeft} ${freeLessonsLeft > 1 ? 'restantes' : 'restante'})`}
                              </p>
                            </div>
                            <PrimaryButton
                              onClick={() => {
                                if (dailyLimitReached) {
                                  openPlusSheet();
                                } else {
                                  playTapSound();
                                  navigate(lessonPath);
                                }
                              }}
                            >
                              {dailyLimitReached
                                ? `Débloquer · ${weeklyPriceLabel}`
                                : isCompleted
                                  ? 'Revoir'
                                  : 'Commencer'}
                            </PrimaryButton>
                          </Card>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (dailyLimitReached) {
                                openPlusSheet();
                              } else {
                                playTapSound();
                                navigate(lessonPath);
                              }
                            }}
                            className="w-full min-h-[56px] text-left rounded-lg bg-card text-on-card border border-border-interactive p-gutter-lg flex items-center justify-between gap-gutter-md transition-[transform,background-color] duration-150 ease-out hover:bg-brand-indigo/15 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime"
                          >
                            <div className="flex flex-col gap-gutter-xs min-w-0">
                              <h4 className="text-lg font-bold text-on-card leading-6 text-balance">
                                {mod.title}
                              </h4>
                              <p className="text-base text-dim-text tabular-nums">
                                {dailyLimitReached && typeof freeLessonsLimit === 'number'
                                  ? `Limite de ${freeLessonsLimit} leçons atteinte · ${questionsLabel}`
                                  : `${mod.durationMin} min · ${questionsLabel}${isCompleted ? ' · Terminé' : ''}`}
                              </p>
                            </div>
                            <ChevronRightIcon className="w-5 h-5 text-on-card shrink-0" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </section>

      <LumoPlusSheet
        open={plusSheetOpen}
        onClose={() => setPlusSheetOpen(false)}
        onActivated={() => setPlusToastVisible(true)}
        trigger={trialEnded ? 'trial_ended' : 'account'}
      />
    </AppShell>
  );
}
