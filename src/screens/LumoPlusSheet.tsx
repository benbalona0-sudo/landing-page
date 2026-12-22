import {useEffect, useRef, useState, type FormEvent} from 'react';
import {APP_CONFIG, formatFcfa, type PlanConfig} from '../config/appConfig';
import {
  buildPaywallWording,
  countLearnedGeneralWords,
  getFieldPreviewTerms,
  getFieldWordsCount,
  getLowestDailyPriceFcfa,
  getPendingPayment,
  getPlanDailyPriceFcfa,
  getPlanSavingsPercent,
} from '../config/paywall';
import {
  buildTrialRecapLine,
  countWordsSeenDuringTrial,
  getTrialCountdown,
  getTrialWindowMs,
  isActiveTrial,
  isTrialEnded as isTrialEndedSub,
  readTrialMeta,
} from '../config/trial';
import {
  PAYMENT_REFRESH_INTERVAL_MS,
  buildWhatsappProofUrl,
  formatDownloadSizeFr,
  getPaymentStatusDisplay,
  getSupportResponseTimeText,
} from '../config/payment';
import {
  downloadPremiumContentFromServer,
  type PremiumDownloadProgress,
} from '../services/premiumContentService';
import {readPremiumMeta} from '../services/premiumContentStore';
import {refreshContentBundle} from '../content/useContent';
import {useOnlineStatus} from '../lib/registerServiceWorker';
import {
  disablePreviewBypass,
  refreshPayments,
  refreshSubscription,
  useAuth,
} from '../data/authStore';
import {useProfile} from '../data/profileStore';
import {useSrsStore} from '../data/srsStore';
import {
  formatDateFr,
  getPlanLabel,
  submitManualPaymentRequest,
} from '../services/subscriptionService';
import {trackEvent} from '../services/funnelService';
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  BottomSheet,
  Card,
  CheckCircleIcon,
  CheckIcon,
  Chip,
  ClockIcon,
  DownloadIcon,
  LockIcon,
  MessageIcon,
  PrimaryButton,
  ProgressBar,
  RefreshIcon,
  SecondaryButton,
  TextButton,
  playSelectSound,
  playTapSound,
  playUnlockSound,
} from '../ui';

export interface LumoPlusSheetProps {
  open: boolean;
  onClose: () => void;
  onActivated?: () => void;
  trigger?: 'locked_module' | 'lesson_result' | 'trial_ended' | 'account';
}

type PaywallStep = 'plan' | 'checkout';

export function LumoPlusSheet({
  open,
  onClose,
  onActivated,
  trigger = 'account',
}: LumoPlusSheetProps) {
  const auth = useAuth();
  const profile = useProfile();
  const srs = useSrsStore();
  const isOnline = useOnlineStatus();
  const subscription = auth.subscription;
  const isSubscribed = subscription.isActive;
  const trialActive = isActiveTrial(subscription);
  const trialCountdown = trialActive ? getTrialCountdown(subscription.expiresAt) : null;
  const trialMeta = readTrialMeta();
  const endedTrial = isTrialEndedSub(subscription);
  const isTrialEnded =
    !isSubscribed && (subscription.status === 'expiré' || trigger === 'trial_ended');
  const trialWordsSeen = endedTrial
    ? countWordsSeenDuringTrial(
        srs.history,
        getTrialWindowMs({
          expiresAtIso: subscription.expiresAt,
          startedAtMs: trialMeta.startedAtMs,
          trialDays: trialMeta.trialDays,
        }),
      )
    : 0;
  const trialRecapLine = endedTrial
    ? buildTrialRecapLine(trialWordsSeen, trialMeta.trialDays)
    : null;
  const pendingPayment = !isSubscribed ? getPendingPayment(auth.payments) : null;
  const latestPayment = auth.payments[0] ?? null;
  const latestRejectedPayment =
    !isSubscribed && !pendingPayment && latestPayment?.status === 'rejeté'
      ? latestPayment
      : null;
  const latestConfirmedPayment =
    isSubscribed && latestPayment?.status === 'confirmé' ? latestPayment : null;
  const supportResponseTime = getSupportResponseTimeText();
  const plusSizeLabel = formatDownloadSizeFr(APP_CONFIG.offline.plusContentSizeBytes);
  const whatsappUrl = pendingPayment
    ? buildWhatsappProofUrl({
        planLabel: getPlanLabel(pendingPayment.plan),
        reference: pendingPayment.reference_transaction,
        firstName: auth.remoteProfile?.prenom,
      })
    : null;

  const generalWordsLearned = countLearnedGeneralWords(srs.items);
  const fieldWordsAvailable = getFieldWordsCount(profile.track);
  const previewTerms = getFieldPreviewTerms(profile.track, 5);
  const lowestDailyPriceFcfa = getLowestDailyPriceFcfa(APP_CONFIG.plans);

  const wording = buildPaywallWording({
    generalWordsLearned,
    fieldWordsAvailable,
    dailyPriceFcfa: lowestDailyPriceFcfa,
    trackId: profile.track,
    trialEnded: isTrialEnded,
  });

  const comparisonRows: Array<{
    feature: string;
    free: string;
    plus: string;
    freeIncluded: boolean;
  }> = [
    {
      feature: `${APP_CONFIG.freeLimits.generalModulesCount} modules d’anglais général`,
      free: 'Inclus',
      plus: 'Inclus',
      freeIncluded: true,
    },
    {
      feature: `Modules de ta filière (${fieldWordsAvailable} mots)`,
      free: '1 mot',
      plus: 'Tout',
      freeIncluded: false,
    },
    {
      feature: 'QCM, traduction et phrases',
      free: 'Général',
      plus: 'Complet',
      freeIncluded: false,
    },
    {
      feature: '« Tes points faibles »',
      free: 'Bloqué',
      plus: 'Inclus',
      freeIncluded: false,
    },
    {
      feature: 'Révision hors ligne',
      free: 'Général',
      plus: 'Complet',
      freeIncluded: false,
    },
  ];

  const [step, setStep] = useState<PaywallStep>('plan');
  const [selectedPlanId, setSelectedPlanId] = useState<PlanConfig['id']>('mensuel');
  const [operateur, setOperateur] = useState<string>(APP_CONFIG.payment.operators[0]);
  const [telephonePayeur, setTelephonePayeur] = useState('');
  const [referenceTx, setReferenceTx] = useState('');
  const [copiedNumber, setCopiedNumber] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [downloadingPlus, setDownloadingPlus] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<PremiumDownloadProgress | null>(null);
  const [plusDownloaded, setPlusDownloaded] = useState(false);
  const [plusDownloadedMeta, setPlusDownloadedMeta] = useState<{
    sizeBytes: number;
    rowCount: number;
  } | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      setStep('plan');
      setCopiedNumber(false);
      setErrorMessage(null);
      setSuccessMessage(null);
    }
  }, [open]);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [step, open]);

  useEffect(() => {
    let active = true;
    if (!open || !isSubscribed) return;
    void readPremiumMeta().then((meta) => {
      if (!active) return;
      setPlusDownloaded(meta.downloaded);
      setPlusDownloadedMeta(
        meta.downloaded
          ? {sizeBytes: meta.sizeBytes, rowCount: meta.rowCount}
          : null,
      );
    });
    return () => {
      active = false;
    };
  }, [open, isSubscribed]);

  const selectedPlan =
    APP_CONFIG.plans.find((p) => p.id === selectedPlanId) ?? APP_CONFIG.plans[0];
  const selectedPlanDaily = getPlanDailyPriceFcfa(selectedPlan);

  const handleCopyNumber = async () => {
    playTapSound();
    try {
      await navigator.clipboard.writeText(APP_CONFIG.payment.mobileMoneyNumber);
      setCopiedNumber(true);
      window.setTimeout(() => setCopiedNumber(false), 2500);
    } catch {
      setCopiedNumber(false);
    }
  };

  const handleDownloadPlusContent = async () => {
    playTapSound();
    setDownloadError(null);
    setDownloadProgress({loadedRows: 0, totalRows: 0, percent: 0, sizeBytes: 0});
    setDownloadingPlus(true);
    try {
      const res = await downloadPremiumContentFromServer({
        updateMode: profile.updateMode,
        online: isOnline,
        onProgress: (progress) => setDownloadProgress(progress),
      });
      if (!res.ok) {
        setDownloadError(
          res.error ?? 'Téléchargement impossible pour le moment. Réessaie en Wi-Fi.',
        );
        return;
      }
      setPlusDownloaded(true);
      setPlusDownloadedMeta({sizeBytes: res.sizeBytes, rowCount: res.rowCount});
      await refreshContentBundle();
    } finally {
      setDownloadingPlus(false);
    }
  };

  const paywallTrackedForOpenRef = useRef(false);
  useEffect(() => {
    if (!open) {
      paywallTrackedForOpenRef.current = false;
      return;
    }
    if (!isSubscribed && !paywallTrackedForOpenRef.current) {
      paywallTrackedForOpenRef.current = true;
      trackEvent('paywall_view');
    }
  }, [open, isSubscribed]);

  useEffect(() => {
    if (!open || !isOnline || !auth.user) {
      return;
    }
    const refreshBoth = () => {
      void Promise.all([refreshSubscription(), refreshPayments()]);
    };
    refreshBoth();
    const intervalId = window.setInterval(refreshBoth, PAYMENT_REFRESH_INTERVAL_MS);
    return () => window.clearInterval(intervalId);
  }, [open, isOnline, auth.user?.id]);

  const handleRefreshStatus = async () => {
    playTapSound();
    setErrorMessage(null);
    setSuccessMessage(null);
    setChecking(true);
    try {
      const [updated] = await Promise.all([refreshSubscription(), refreshPayments()]);
      if (updated.isActive) {
        playUnlockSound();
        setSuccessMessage('Paiement confirmé, Lumo Plus est activé.');
        onActivated?.();
      } else {
        setSuccessMessage('Statut vérifié : aucune activation confirmée pour le moment.');
      }
    } finally {
      setChecking(false);
    }
  };

  const handleSubmitPayment = async (event: FormEvent) => {
    event.preventDefault();
    if (!auth.user) {
      setErrorMessage('Connecte-toi d’abord à ton compte pour envoyer une demande.');
      return;
    }

    playTapSound();
    setErrorMessage(null);
    setSuccessMessage(null);
    setSubmitting(true);
    try {
      const res = await submitManualPaymentRequest({
        userId: auth.user.id,
        planId: selectedPlan.id,
        operateur,
        telephonePayeur,
        referenceTransaction: referenceTx,
      });

      if (!res.ok) {
        setErrorMessage(res.error ?? 'Impossible d’enregistrer ta demande.');
        return;
      }

      trackEvent('payment_request');
      setTelephonePayeur('');
      setReferenceTx('');
      setStep('plan');
      setSuccessMessage(
        'En attente de vérification. Ton accès Lumo Plus sera activé dès confirmation de ton paiement.',
      );
      await refreshPayments();
    } finally {
      setSubmitting(false);
    }
  };

  const sheetTitle = pendingPayment
    ? 'En attente de vérification'
    : step === 'checkout'
      ? 'Paiement Mobile Money'
      : isSubscribed
        ? 'Lumo Plus est activé'
        : wording.headline;

  return (
    <BottomSheet
      open={open}
      title={sheetTitle}
      className="sm:max-w-lg"
      onClose={() => {
        playTapSound();
        onClose();
      }}
    >
      <div
        ref={scrollContainerRef}
        className="flex flex-col gap-gutter-lg max-h-[60vh] overflow-y-auto pr-gutter-xs"
      >
        {isSubscribed && step === 'plan' && (
          <div className="flex flex-col gap-gutter-md">
            <Card variant="success" className="flex flex-col gap-gutter-sm" role="status">
              <div className="flex items-center gap-gutter-sm">
                <CheckCircleIcon className="w-6 h-6 text-success shrink-0" />
                <span className="text-lg font-bold text-on-success-surface">
                  {latestConfirmedPayment
                    ? 'Paiement confirmé, Lumo Plus est activé'
                    : `Forfait ${getPlanLabel(subscription.plan)} actif`}
                </span>
              </div>
              {trialCountdown && trialCountdown.active && (
                <p className="text-base font-semibold text-on-success-surface leading-6 tabular-nums">
                  {trialCountdown.label}
                </p>
              )}
              {subscription.expiresAt && (
                <p className="text-base text-on-success-surface leading-6">
                  Valable jusqu’au {formatDateFr(subscription.expiresAt)}.
                </p>
              )}
              {trialCountdown && trialCountdown.active && (
                <p className="text-base text-on-success-surface leading-6">
                  {trialCountdown.isLastDay
                    ? 'Ton essai se termine bientôt : choisis un forfait ci-dessous pour garder un accès continu.'
                    : 'Choisis un forfait ci-dessous quand tu es prêt pour continuer sans interruption.'}
                </p>
              )}
              {subscription.fromGraceCache && (
                <p className="text-base text-on-success-surface leading-6">
                  Accès maintenu hors ligne (vérifié récemment).
                </p>
              )}
            </Card>

            <Card variant="outlined" className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-sm">
                <h3 className="text-base font-bold text-on-card">
                  Contenu Lumo Plus hors ligne
                </h3>
                <span className="text-base font-semibold text-accent-text tabular-nums shrink-0">
                  {plusDownloadedMeta
                    ? formatDownloadSizeFr(plusDownloadedMeta.sizeBytes)
                    : `~${plusSizeLabel}`}
                </span>
              </div>
              {plusDownloaded ? (
                <p className="text-base text-dim-text leading-6">
                  Contenu Plus enregistré hors ligne
                  {plusDownloadedMeta
                    ? ` (${plusDownloadedMeta.rowCount} questions · ${formatDownloadSizeFr(plusDownloadedMeta.sizeBytes)})`
                    : ` (${plusSizeLabel})`}
                  . Tu peux réviser sans internet.
                </p>
              ) : (
                <>
                  <p className="text-base text-dim-text leading-6">
                    Télécharge les modules Informatique depuis le serveur sécurisé pour réviser sans connexion (~{plusSizeLabel}).
                    {profile.updateMode === 'wifi'
                      ? ' Mode « Wi-Fi uniquement » actif dans ton profil.'
                      : ' Conseil : utilise le Wi-Fi.'}
                  </p>
                  {downloadingPlus && downloadProgress && (
                    <div className="flex flex-col gap-gutter-xs" aria-live="polite">
                      <ProgressBar
                        value={downloadProgress.percent}
                        label="Progression du téléchargement"
                      />
                      <p className="text-base text-dim-text leading-6 tabular-nums">
                        {downloadProgress.totalRows > 0
                          ? `${downloadProgress.loadedRows} / ${downloadProgress.totalRows} questions (${downloadProgress.percent} % · ${formatDownloadSizeFr(downloadProgress.sizeBytes)})`
                          : 'Préparation du téléchargement…'}
                      </p>
                    </div>
                  )}
                  {downloadError && (
                    <p className="text-base text-error leading-6" role="alert">
                      {downloadError}
                    </p>
                  )}
                  <SecondaryButton
                    type="button"
                    loading={downloadingPlus}
                    loadingLabel="Téléchargement…"
                    disabled={!isOnline}
                    onClick={() => void handleDownloadPlusContent()}
                    icon={<DownloadIcon className="w-5 h-5 shrink-0" />}
                  >
                    {isOnline
                      ? `Télécharger le contenu Plus (~${plusSizeLabel})`
                      : 'Connexion requise pour télécharger'}
                  </SecondaryButton>
                </>
              )}
            </Card>
          </div>
        )}

        {pendingPayment ? (
          <div className="flex flex-col gap-gutter-md">
            <Card variant="warning" className="flex flex-col gap-gutter-sm" role="status">
              <div className="flex items-center gap-gutter-sm">
                <ClockIcon className="w-5 h-5 text-warning shrink-0" />
                <span className="text-lg font-bold text-on-card">
                  En attente de vérification
                </span>
              </div>
              <p className="text-base text-on-card leading-6">
                Demande {getPlanLabel(pendingPayment.plan)} ({formatFcfa(pendingPayment.montant)}) ·{' '}
                {pendingPayment.operateur} · Réf. {pendingPayment.reference_transaction}.
              </p>
              <p className="text-base text-dim-text leading-6">
                Aucun accès provisoire n’est activé avant confirmation.
                {supportResponseTime
                  ? ` Délai habituel : ${supportResponseTime}.`
                  : ` Délai habituel : ${APP_CONFIG.payment.supportResponseTime}.`}
              </p>
              {whatsappUrl ? (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[48px] px-gutter-md py-gutter-sm rounded-full bg-surface text-on-surface border border-border-interactive inline-flex items-center justify-center gap-gutter-sm text-base font-semibold text-center leading-5 transition-colors hover:border-accent-lime focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime"
                >
                  <MessageIcon className="w-5 h-5 shrink-0" />
                  <span>Envoyer la preuve sur WhatsApp</span>
                </a>
              ) : (
                <div className="flex flex-col gap-gutter-xs">
                  <SecondaryButton
                    type="button"
                    disabled
                    icon={<MessageIcon className="w-5 h-5 shrink-0" />}
                  >
                    Envoyer la preuve sur WhatsApp
                  </SecondaryButton>
                  <p className="text-base text-dim-text leading-6">
                    Numéro WhatsApp à configurer ({APP_CONFIG.payment.whatsappNumber}).
                  </p>
                </div>
              )}
            </Card>
          </div>
        ) : step === 'plan' ? (
          <>
            {!isSubscribed && latestRejectedPayment && (() => {
              const statusDisplay = getPaymentStatusDisplay(latestRejectedPayment);
              return (
                <Card variant="error" className="flex flex-col gap-gutter-xs" role="alert">
                  <div className="flex items-center gap-gutter-sm">
                    <AlertCircleIcon className="w-5 h-5 text-error shrink-0" />
                    <span className="text-lg font-bold text-on-error-surface">
                      {statusDisplay.label}
                    </span>
                  </div>
                  <p className="text-base text-on-error-surface leading-6">
                    Demande {getPlanLabel(latestRejectedPayment.plan)} · Réf. {latestRejectedPayment.reference_transaction}.
                  </p>
                  {statusDisplay.reason && (
                    <p className="text-base text-on-error-surface leading-6">
                      Motif : {statusDisplay.reason}
                    </p>
                  )}
                </Card>
              );
            })()}

            {!isSubscribed && (
              <>
                <Card variant="brand" className="flex flex-col gap-gutter-sm">
                  <span className="text-base font-semibold text-accent-lime">
                    {endedTrial
                      ? 'Essai gratuit terminé'
                      : isTrialEnded
                        ? 'Accès Plus expiré'
                        : 'Débloque tout le vocabulaire de ta filière'}
                  </span>
                  {trialRecapLine && (
                    <p className="text-base font-semibold text-on-brand-indigo leading-6 tabular-nums">
                      {trialRecapLine}
                    </p>
                  )}
                  <p className="text-lg font-bold text-on-brand-indigo leading-6 text-pretty">
                    {wording.body}
                  </p>
                  {previewTerms.length > 0 && (
                    <p className="text-base text-brand-muted leading-6">
                      Exemples inclus : {previewTerms.join(' · ')}
                    </p>
                  )}
                  <p className="text-base text-accent-lime font-semibold leading-6 tabular-nums">
                    {wording.priceLine}
                  </p>
                </Card>

                <section aria-label="Comparatif Gratuit et Lumo Plus" className="flex flex-col gap-gutter-xs">
                  <div
                    role="table"
                    aria-label="Comparaison des fonctionnalités"
                    className="w-full rounded-lg border border-border-interactive/40 bg-surface overflow-hidden"
                  >
                    <div
                      role="row"
                      className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-gutter-sm items-center px-gutter-md py-gutter-sm border-b border-border-interactive/40 bg-card"
                    >
                      <span role="columnheader" className="text-base font-semibold text-dim-text">
                        Ce que tu obtiens
                      </span>
                      <span role="columnheader" className="text-base font-semibold text-dim-text text-right min-w-[68px]">
                        Gratuit
                      </span>
                      <span role="columnheader" className="text-base font-bold text-accent-text text-right min-w-[68px]">
                        Plus
                      </span>
                    </div>
                    {comparisonRows.map((row, idx) => (
                      <div
                        key={row.feature}
                        role="row"
                        className={[
                          'grid grid-cols-[minmax(0,1fr)_auto_auto] gap-gutter-sm items-center px-gutter-md py-gutter-sm',
                          idx < comparisonRows.length - 1 ? 'border-b border-border-interactive/25' : '',
                        ].join(' ')}
                      >
                        <span role="cell" className="text-base text-on-surface leading-5">
                          {row.feature}
                        </span>
                        <span
                          role="cell"
                          className="inline-flex items-center justify-end gap-gutter-xs text-base text-dim-text min-w-[68px]"
                        >
                          {row.freeIncluded ? (
                            <CheckIcon className="w-4 h-4 text-dim-text shrink-0" />
                          ) : row.free === 'Bloqué' ? (
                            <LockIcon className="w-4 h-4 text-dim-text shrink-0" />
                          ) : null}
                          <span>{row.free === 'Bloqué' ? 'Non' : row.free}</span>
                        </span>
                        <span
                          role="cell"
                          className="inline-flex items-center justify-end gap-gutter-xs text-base font-semibold text-success min-w-[68px]"
                        >
                          <CheckIcon className="w-4 h-4 text-success shrink-0" />
                          <span>{row.plus}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )}

            <div className="flex flex-col gap-gutter-sm">
              <h3 className="text-base font-bold text-on-card">
                {isSubscribed ? 'Prolonger mon abonnement' : 'Choisis ton offre'}
              </h3>
              <div
                className="flex flex-col gap-gutter-sm"
                role="radiogroup"
                aria-label="Choix de l'offre"
              >
                {APP_CONFIG.plans.map((plan) => {
                  const dailyPrice = getPlanDailyPriceFcfa(plan);
                  const savings = getPlanSavingsPercent(plan, APP_CONFIG.plans);
                  const isSelected = selectedPlanId === plan.id;
                  const isBestValue = savings > 0 && plan.id === 'semestriel';

                  return (
                    <button
                      key={plan.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => {
                        playSelectSound();
                        setSelectedPlanId(plan.id);
                      }}
                      className={[
                        'w-full min-h-[72px] p-gutter-lg rounded-lg flex items-center justify-between gap-gutter-md text-left transition-[transform,background-color,border-color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime',
                        isSelected
                          ? 'bg-brand-indigo text-on-brand-indigo border-2 border-accent-lime'
                          : 'bg-surface text-on-surface border border-border-interactive hover:border-accent-lime/70 active:scale-[0.99]',
                      ].join(' ')}
                    >
                      <div className="flex items-start gap-gutter-md min-w-0">
                        <span
                          className={[
                            'mt-0.5 inline-flex items-center justify-center w-6 h-6 rounded-full border-2 shrink-0',
                            isSelected ? 'border-accent-lime bg-accent-lime text-on-accent-lime' : 'border-border-interactive',
                          ].join(' ')}
                          aria-hidden="true"
                        >
                          {isSelected && <CheckIcon className="w-4 h-4" />}
                        </span>
                        <div className="flex flex-col gap-gutter-xs min-w-0">
                          <div className="flex flex-wrap items-center gap-gutter-xs">
                            <span className="text-lg font-bold leading-6 whitespace-nowrap">
                              {plan.label}
                            </span>
                            {plan.highlight && (
                              <Chip variant="accent" className="whitespace-nowrap">Populaire</Chip>
                            )}
                          </div>
                          <span
                            className={[
                              'text-base leading-5 tabular-nums',
                              isSelected ? 'text-brand-muted' : 'text-dim-text',
                            ].join(' ')}
                          >
                            {plan.durationDays} jours
                            {savings > 0 ? ` · -${savings} %` : ''}
                            {isBestValue && !plan.highlight ? ' · Meilleur tarif' : ''}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col items-end shrink-0 tabular-nums">
                        <span className="text-lg font-bold leading-6">
                          {formatFcfa(plan.priceFcfa)}
                        </span>
                        <span
                          className={[
                            'text-base leading-5 font-semibold',
                            isSelected ? 'text-accent-lime' : 'text-dim-text',
                          ].join(' ')}
                        >
                          {formatFcfa(dailyPrice)} / j
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {!isSubscribed && (
              <Card variant="base" className="flex flex-col gap-gutter-xs bg-surface/70">
                <span className="text-base font-bold text-on-card">
                  Comment se passe l’activation
                </span>
                <ol className="flex flex-col gap-gutter-xs text-base text-dim-text leading-6">
                  <li>1. Choisis ton offre — sans prélèvement automatique.</li>
                  <li>2. Envoie par {APP_CONFIG.payment.operators.join(', ')}.</li>
                  <li>3. Activation après vérification manuelle de ta référence.</li>
                </ol>
              </Card>
            )}
          </>
        ) : (
          <div className="flex flex-col gap-gutter-md">
            <Card variant="brand" className="flex items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs min-w-0">
                <span className="text-lg font-bold text-on-brand-indigo leading-6">
                  {selectedPlan.label} · {formatFcfa(selectedPlan.priceFcfa)}
                </span>
                <span className="text-base text-brand-muted leading-5 tabular-nums">
                  {selectedPlan.durationDays} jours · {formatFcfa(selectedPlanDaily)} / jour
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setStep('plan');
                }}
                className="inline-flex items-center gap-gutter-xs min-h-[44px] px-gutter-md rounded-full bg-surface text-on-surface border border-border-interactive text-base font-semibold whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime"
              >
                <ArrowLeftIcon className="w-4 h-4 shrink-0" />
                <span>Changer</span>
              </button>
            </Card>

            <Card variant="outlined" className="flex flex-col gap-gutter-sm">
              <h3 className="text-base font-bold text-on-card">
                1. Envoie {formatFcfa(selectedPlan.priceFcfa)} par Mobile Money
              </h3>
              <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
                <div className="flex flex-col">
                  <span className="text-base text-dim-text leading-5">Numéro</span>
                  <strong className="text-lg text-on-card select-all tabular-nums">
                    {APP_CONFIG.payment.mobileMoneyNumber}
                  </strong>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyNumber()}
                  className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-md rounded-full bg-surface text-on-surface border border-border-interactive text-base font-semibold whitespace-nowrap shrink-0 transition-colors hover:border-accent-lime focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime"
                >
                  {copiedNumber && <CheckIcon className="w-4 h-4 text-success shrink-0" />}
                  <span>{copiedNumber ? 'Copié' : 'Copier'}</span>
                </button>
              </div>
              <p className="text-base text-dim-text leading-6">
                Bénéficiaire :{' '}
                <strong className="text-on-card">
                  {APP_CONFIG.payment.beneficiaryName}
                </strong>
              </p>
            </Card>

            <form
              onSubmit={handleSubmitPayment}
              className="flex flex-col gap-gutter-md"
              noValidate
            >
              <h3 className="text-base font-bold text-on-card">
                2. Indique ta référence de transfert
              </h3>

              <div className="flex flex-col gap-gutter-xs">
                <span className="text-base font-semibold text-on-card">Opérateur</span>
                <div
                  className="grid grid-cols-3 gap-gutter-xs"
                  role="radiogroup"
                  aria-label="Opérateur Mobile Money"
                >
                  {APP_CONFIG.payment.operators.map((op) => {
                    const active = operateur === op;
                    return (
                      <button
                        key={op}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          playSelectSound();
                          setOperateur(op);
                        }}
                        className={[
                          'min-h-[44px] px-gutter-xs rounded-md text-sm sm:text-base font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime',
                          active
                            ? 'bg-brand-indigo text-on-brand-indigo border-2 border-accent-lime'
                            : 'bg-surface text-on-surface border border-border-interactive',
                        ].join(' ')}
                      >
                        {op}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="pay-phone"
                  className="text-base font-semibold text-on-card"
                >
                  Numéro ayant payé
                </label>
                <input
                  id="pay-phone"
                  type="tel"
                  required
                  value={telephonePayeur}
                  onChange={(e) => setTelephonePayeur(e.target.value)}
                  placeholder="Ex. 01 97 00 00 00"
                  className="w-full min-h-[48px] px-gutter-md rounded-md bg-surface text-on-surface border border-border-interactive text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime"
                />
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="pay-ref"
                  className="text-base font-semibold text-on-card"
                >
                  Référence / ID de transaction
                </label>
                <input
                  id="pay-ref"
                  type="text"
                  required
                  value={referenceTx}
                  onChange={(e) => setReferenceTx(e.target.value)}
                  placeholder="Ex. MP260123.1234.A12345"
                  className="w-full min-h-[48px] px-gutter-md rounded-md bg-surface text-on-surface border border-border-interactive text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime"
                />
              </div>

              <p className="text-base text-dim-text leading-6">
                Aucun prélèvement automatique. Aucun accès provisoire avant vérification manuelle.
              </p>

              <PrimaryButton
                type="submit"
                loading={submitting}
                loadingLabel="Envoi en cours…"
              >
                Envoyer ma demande ({formatFcfa(selectedPlan.priceFcfa)})
              </PrimaryButton>
            </form>
          </div>
        )}

        {errorMessage && (
          <Card variant="error" className="flex items-start gap-gutter-sm" role="alert">
            <AlertCircleIcon className="w-5 h-5 text-error shrink-0 mt-0.5" />
            <p className="text-base text-on-error-surface leading-6">{errorMessage}</p>
          </Card>
        )}

        {successMessage && (
          <Card variant="success" className="flex items-start gap-gutter-sm" role="status">
            <CheckCircleIcon className="w-5 h-5 text-success shrink-0 mt-0.5" />
            <p className="text-base text-on-success-surface leading-6">{successMessage}</p>
          </Card>
        )}

        {auth.user && auth.payments.length > 0 && step === 'plan' && (
          <div className="flex flex-col gap-gutter-sm">
            <h3 className="text-base font-bold text-on-card">
              Mes dernières demandes
            </h3>
            {auth.payments.slice(0, 4).map((p) => {
              const statusDisplay = getPaymentStatusDisplay(p);
              return (
                <Card
                  key={p.id}
                  variant="base"
                  className="flex flex-col gap-gutter-xs"
                >
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <div className="flex flex-col min-w-0">
                      <span className="text-base font-semibold text-on-card truncate">
                        {getPlanLabel(p.plan)} · {formatFcfa(p.montant)}
                      </span>
                      <span className="text-base text-dim-text truncate">
                        {p.operateur} · {p.reference_transaction}
                      </span>
                    </div>
                    <Chip variant={statusDisplay.tone}>
                      {statusDisplay.shortLabel}
                    </Chip>
                  </div>
                  <span className="text-base text-dim-text leading-5">
                    {statusDisplay.label}
                    {statusDisplay.reason ? ` — ${statusDisplay.reason}` : ''}
                  </span>
                </Card>
              );
            })}
          </div>
        )}

        {auth.user && step === 'plan' && (
          <SecondaryButton
            type="button"
            loading={checking}
            loadingLabel="Vérification…"
            onClick={handleRefreshStatus}
            icon={<RefreshIcon className="w-5 h-5 shrink-0" />}
          >
            Vérifier mon statut d’abonnement
          </SecondaryButton>
        )}
      </div>

      <div className="flex flex-col gap-gutter-xs pt-gutter-md border-t border-border-interactive/30 shrink-0">
        {!pendingPayment && step === 'plan' && (
          auth.user ? (
            <PrimaryButton
              type="button"
              onClick={() => {
                playTapSound();
                setErrorMessage(null);
                setStep('checkout');
              }}
            >
              Continuer avec {selectedPlan.label} ({formatFcfa(selectedPlan.priceFcfa)})
            </PrimaryButton>
          ) : (
            <div className="flex flex-col gap-gutter-xs">
              <PrimaryButton
                type="button"
                onClick={() => {
                  playTapSound();
                  onClose();
                  disablePreviewBypass();
                }}
              >
                Se connecter pour activer ({formatFcfa(selectedPlan.priceFcfa)})
              </PrimaryButton>
              <p className="text-base text-dim-text text-center leading-6">
                Ton compte permet de retrouver ton accès sur ton téléphone.
              </p>
            </div>
          )
        )}

        <div className="flex justify-center">
          <TextButton
            onClick={() => {
              playTapSound();
              onClose();
            }}
          >
            Fermer
          </TextButton>
        </div>
      </div>
    </BottomSheet>
  );
}
