import {useEffect, useMemo, useRef, useState, type CSSProperties} from 'react';
import {navigate} from '../app/router';
import {
  VALID_QUESTION_TYPES,
  filterQuestions,
  type Question,
} from '../content/loader.js';
import {useContent} from '../content/useContent';
import {
  activatePlusTrial,
  disablePreviewBypass,
  refreshPendingSyncCount,
  useAuth,
} from '../data/authStore';
import {APP_CONFIG, formatFcfa} from '../config/appConfig';
import {
  CONTENT_TRACKS,
  isFreeTrack,
  isModuleFree,
  normalizeContentFieldId,
} from '../config/content';
import {
  buildPaywallWording,
  canShowLessonResultPaywall,
  countLearnedGeneralWords,
  getFieldWordsCount,
  getLowestDailyPriceFcfa,
  getPendingPayment,
  getWeeklyPriceLabel,
  markLessonResultPaywallShown,
} from '../config/paywall';
import {getModulePreview} from '../config/previews';
import {
  TRIAL_DAYS_DEFAULT,
  isTrialEligible,
  setPendingTrialAfterAuth,
} from '../config/trial';
import {
  TRACK_LABELS,
  useProfile,
  type LevelId,
} from '../data/profileStore';
import {
  completeLessonProgress,
  hydrateProgressFromCloud,
  recordFreeWordUsed,
  useProgress,
  type AxisId,
} from '../data/progressStore';
import {enqueueReport} from '../data/reportQueueStore';
import {
  getSrsStore,
  getWeakQuestionIds,
  recordSrsAnswer,
  useSrsStore,
} from '../data/srsStore';
import {submitQuestionFeedback} from '../services/feedbackService';
import {trackEvent} from '../services/funnelService';
import {
  consumeServerLessonSlot,
  pushSingleSrsAnswer,
} from '../services/progressSyncService';
import {getPlanLabel} from '../services/subscriptionService';
import {isAcceptedAnswer} from '../engine/answers.js';
import {createSeededRng} from '../engine/draw.js';
import {
  buildQuizSession,
  getModeAvailability,
  SESSION_MODE_LABELS,
  type SessionMode,
} from '../engine/session.js';
import {
  ArrowLeftIcon,
  BoltIcon,
  BottomSheet,
  Card,
  CheckIcon,
  Chip,
  ClockIcon,
  CloseIcon,
  EmptyState,
  FlagIcon,
  LightbulbIcon,
  LockBadge,
  LockIcon,
  PrimaryButton,
  ProgressBar,
  ProgressRing,
  SecondaryButton,
  SparklesIcon,
  StreakIcon,
  TextButton,
  VolumeIcon,
  playCompleteSound,
  playCorrectSound,
  playTapSound,
  playWrongSound,
  speakEnglish,
  stopEnglishSpeech,
} from '../ui';
import {LumoPlusSheet} from './LumoPlusSheet';
import {CompleterQuestionView} from './quiz/CompleterQuestionView';
import {QcmQuestionView} from './quiz/QcmQuestionView';
import {TraductionQuestionView} from './quiz/TraductionQuestionView';
import {VraiFauxQuestionView} from './quiz/VraiFauxQuestionView';

const LEVEL_LABELS: Record<LevelId, string> = {
  debutant: 'Débutant',
  intermediaire: 'Intermédiaire',
  avance: 'Avancé',
};

const REPORT_REASONS = [
  'Réponse fausse',
  'Question confuse',
  'Faute de frappe',
  'Autre',
] as const;

interface ResolvedModule {
  trackId: string;
  axisId: AxisId;
  axisTitle: string;
  moduleId: string;
  moduleTitle: string;
  totalModulesInAxis: number;
}

interface PreparedSessionItem {
  source: Question;
  shuffledChoices: string[];
  correctChoiceIndex?: number;
}

interface CheckedState {
  correct: boolean;
  expectedDisplay: string;
  correctIndex?: number;
}

interface LessonSummary {
  earnedXP: number;
  correctCount: number;
  totalCount: number;
  newStreak: number;
  lessonsToday: number;
  dailyGoal: number;
}

function shuffleWithRng<T>(items: T[], rng: () => number): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function prepareSessionItem(question: Question, seedPrefix: string): PreparedSessionItem {
  if (question.type === 'qcm') {
    const indexed = question.choices.map((text, idx) => ({
      text,
      isCorrect: idx === question.answer_index,
    }));
    const finalIndexed =
      indexed.length > 2
        ? shuffleWithRng(indexed, createSeededRng(`${seedPrefix}-${question.id}-choices`))
        : indexed;
    return {
      source: question,
      shuffledChoices: finalIndexed.map((entry) => entry.text),
      correctChoiceIndex: finalIndexed.findIndex((entry) => entry.isCorrect),
    };
  }

  return {
    source: question,
    shuffledChoices: [],
  };
}

function shouldAutoPlayAudioOnPrompt(question: Question): boolean {
  if (question.type === 'qcm') {
    if (!question.audioText) return false;
    const lower = question.question.toLowerCase();
    if (lower.startsWith('comment dit-on') || lower.startsWith('écris')) {
      return false;
    }
    return true;
  }
  if (question.type === 'vrai_faux') {
    return Boolean(question.audioText);
  }
  if (question.type === 'traduction') {
    return question.direction === 'en_fr' && Boolean(question.audioText || question.prompt);
  }
  return false;
}

function resolveStaticModule(
  trackId: string,
  rawModuleSlug: string,
): ResolvedModule | null {
  const fieldId = normalizeContentFieldId(trackId);
  const track = CONTENT_TRACKS.find((t) => t.id === fieldId);
  if (!track) return null;

  for (const theme of track.themes) {
    const fileAxis = theme.file
      ? theme.file.split('/').pop()?.replace('.json', '') ?? theme.id
      : theme.id;
    for (const mod of theme.modules) {
      if (
        `${fileAxis}-${mod.id}` === rawModuleSlug ||
        `${theme.id}-${mod.id}` === rawModuleSlug ||
        mod.id === rawModuleSlug
      ) {
        return {
          trackId: track.id,
          axisId: fileAxis as AxisId,
          axisTitle: theme.title,
          moduleId: mod.id,
          moduleTitle: mod.title,
          totalModulesInAxis: theme.modules.length,
        };
      }
    }
  }
  return null;
}

export function LessonScreen({moduleId}: {moduleId: string}) {
  const profile = useProfile();
  const auth = useAuth();

  const isMistakesModeQuick = moduleId === 'mistakes';
  const slashIndexQuick = moduleId.indexOf('/');
  const routeTrackIdQuick = isMistakesModeQuick
    ? (profile.track ?? 'informatique')
    : slashIndexQuick !== -1
      ? moduleId.slice(0, slashIndexQuick)
      : (profile.track ?? 'informatique');
  const rawModuleSlugQuick =
    slashIndexQuick !== -1 ? moduleId.slice(slashIndexQuick + 1) : moduleId;
  const staticLockedModule = useMemo(() => {
    if (isMistakesModeQuick || profile.plusActive) return null;
    const candidate = resolveStaticModule(routeTrackIdQuick, rawModuleSlugQuick);
    if (!candidate) return null;
    if (isModuleFree(candidate.trackId, candidate.axisId, candidate.moduleId)) {
      return null;
    }
    return candidate;
  }, [isMistakesModeQuick, profile.plusActive, rawModuleSlugQuick, routeTrackIdQuick]);

  const {bundle, devMode, loading} = useContent({
    skip: Boolean(staticLockedModule),
  });

  const [selectedMode, setSelectedMode] = useState<SessionMode | null>(null);
  const [startingSession, setStartingSession] = useState(false);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [sessionQuestions, setSessionQuestions] = useState<PreparedSessionItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  const [selectedQcmIndex, setSelectedQcmIndex] = useState<number | null>(null);
  const [selectedVfAnswer, setSelectedVfAnswer] = useState<boolean | null>(null);
  const [typedValue, setTypedValue] = useState('');

  const [checkedResult, setCheckedResult] = useState<CheckedState | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [comboStreak, setComboStreak] = useState(0);
  const [missedQuestions, setMissedQuestions] = useState<PreparedSessionItem[]>([]);
  const [isReviewRound, setIsReviewRound] = useState(false);
  const [summary, setSummary] = useState<LessonSummary | null>(null);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReasons, setReportReasons] = useState<string[]>([]);
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitted, setReportSubmitted] = useState(false);
  const [plusSheetOpen, setPlusSheetOpen] = useState(false);
  const [resultPaywallVisible, setResultPaywallVisible] = useState(false);
  const [trialStarting, setTrialStarting] = useState(false);
  const [trialError, setTrialError] = useState<string | null>(null);
  const [trialSuccessDays, setTrialSuccessDays] = useState<number | null>(null);
  const [slotConsumedOnServer, setSlotConsumedOnServer] = useState(false);
  const [mistakesBootstrapped, setMistakesBootstrapped] = useState<string | null>(null);

  const [showWordCards, setShowWordCards] = useState(true);
  const [currentWordIndex, setCurrentWordIndex] = useState(0);
  const [hasEnglishVoice, setHasEnglishVoice] = useState(true);
  const srs = useSrsStore();
  const pendingPayment = !profile.plusActive ? getPendingPayment(auth.payments) : null;
  const weeklyPriceLabel = getWeeklyPriceLabel();

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setHasEnglishVoice(false);
      return;
    }
    const checkVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      const hasEn = voices.length === 0 || voices.some((v) => v.lang && v.lang.toLowerCase().startsWith('en'));
      setHasEnglishVoice(hasEn);
    };
    checkVoices();
    window.speechSynthesis.onvoiceschanged = checkVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  const handleSpeak = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    window.speechSynthesis.speak(utterance);
  };

  


  const isMistakesMode = moduleId === 'mistakes';
  const slashIndex = moduleId.indexOf('/');
  const routeTrackId = isMistakesMode
    ? (profile.track ?? 'informatique')
    : slashIndex !== -1
      ? moduleId.slice(0, slashIndex)
      : (profile.track ?? 'informatique');
  const rawModuleSlug = slashIndex !== -1 ? moduleId.slice(slashIndex + 1) : moduleId;
  const routeKey = `${routeTrackId}/${rawModuleSlug}:${devMode ? 'dev' : 'prod'}:${
    profile.plusActive ? 'plus' : 'free'
  }`;

  const resolvedModule = useMemo<ResolvedModule | null>(() => {
    if (staticLockedModule) return staticLockedModule;
    if (!bundle) return null;
    if (isMistakesMode) {
      const trackSummary = bundle.getTrack(routeTrackId);
      const firstAxis = trackSummary?.axes[0];
      return {
        trackId: routeTrackId,
        axisId: (firstAxis?.id ?? 'culture') as AxisId,
        axisTitle: 'Mots ratés à revoir',
        moduleId: 'mistakes',
        moduleTitle: 'Révision des mots ratés',
        totalModulesInAxis: firstAxis?.modules.length ?? 3,
      };
    }

    const preferredTrack = bundle.getTrack(routeTrackId);
    const searchTracks = preferredTrack ? [preferredTrack] : bundle.tracks;
    for (const track of searchTracks) {
      for (const axis of track.axes) {
        for (const mod of axis.modules) {
          if (`${axis.id}-${mod.id}` === rawModuleSlug || mod.id === rawModuleSlug) {
            return {
              trackId: track.id,
              axisId: axis.id as AxisId,
              axisTitle: axis.title,
              moduleId: mod.id,
              moduleTitle: mod.title,
              totalModulesInAxis: axis.modules.length,
            };
          }
        }
      }
    }
    return null;
  }, [bundle, isMistakesMode, rawModuleSlug, routeTrackId, staticLockedModule]);

  const moduleBank = useMemo<Question[]>(() => {
    if (!bundle) return [];
    if (isMistakesMode) {
      const srs = getSrsStore();
      const trackQuestions = filterQuestions(bundle.allQuestions, {
        track: routeTrackId,
        devMode,
      });
      const weakIds = getWeakQuestionIds(srs.items);
      const byId = new Map(trackQuestions.map((q: any) => [q.id, q]));
      return weakIds
        .map((id) => byId.get(id))
        .filter((q): q is Question => Boolean(q));
    }
    if (!resolvedModule) return [];
    return filterQuestions(bundle.allQuestions, {
      track: resolvedModule.trackId,
      axis: resolvedModule.axisId,
      module: resolvedModule.moduleId,
      devMode,
    });
  }, [bundle, devMode, isMistakesMode, resolvedModule, routeTrackId]);

  const fieldBank = useMemo<Question[]>(() => {
    if (!bundle || !resolvedModule) return [];
    return filterQuestions(bundle.allQuestions, {
      track: resolvedModule.trackId,
      devMode,
    });
  }, [bundle, devMode, resolvedModule]);

  const moduleWords = useMemo(() => {
    const byTerm = new Map<
      string,
      {
        id: string;
        term_en: string;
        term_fr: string;
        definition_en: string;
        explanation_fr: string;
        example_en: string;
        example_fr: string;
      }
    >();

    const extractLegacyFrenchTerm = (q: Question): string => {
      if (q.term_fr) return q.term_fr;
      if (q.type === 'traduction' && q.direction === 'fr_en' && q.prompt) {
        return String(q.prompt).trim();
      }
      if (q.type === 'qcm' && typeof q.question === 'string') {
        if (q.question.startsWith('Que signifie') && Array.isArray(q.choices)) {
          return String(q.choices[q.answer_index] ?? '').trim();
        }
        const match = q.question.match(/Comment dit-on\s+«\s*([^»]+)\s*»/i);
        if (match && match[1]) {
          return match[1].trim();
        }
      }
      return '';
    };

    for (const q of moduleBank) {
      const termEn = String(
        q.term_en || q.englishTerm || (q.direction === 'en_fr' ? q.prompt : '') || '',
      ).trim();
      if (!termEn) continue;
      const key = termEn.toLowerCase();
      const candidateFr = extractLegacyFrenchTerm(q);
      const candidateDef = String(q.definition_en || '').trim();
      const candidateExp = String(q.explanation_fr || '').trim();
      const candidateExEn = String(q.example_en || q.exampleEn || '').trim();
      const candidateExFr = String(q.example_fr || '').trim();

      const existing = byTerm.get(key);
      if (!existing) {
        byTerm.set(key, {
          id: q.id,
          term_en: termEn,
          term_fr: candidateFr,
          definition_en: candidateDef,
          explanation_fr: candidateExp,
          example_en: candidateExEn,
          example_fr: candidateExFr,
        });
      } else {
        if (!existing.term_fr && candidateFr) existing.term_fr = candidateFr;
        if (!existing.definition_en && candidateDef) existing.definition_en = candidateDef;
        if (!existing.explanation_fr && candidateExp) existing.explanation_fr = candidateExp;
        if (!existing.example_en && candidateExEn) existing.example_en = candidateExEn;
        if (!existing.example_fr && candidateExFr) existing.example_fr = candidateExFr;
      }
    }

    return Array.from(byTerm.values()).filter((w) => Boolean(w.term_fr));
  }, [moduleBank]);


  const currentProgress = useProgress();
  const activeRouteTrack = resolvedModule?.trackId ?? routeTrackId;
  const isGeneralTrack = isFreeTrack(activeRouteTrack);
  const freeLessonsLimit = APP_CONFIG.freeLimits.lessonsPerDay;
  const hasDailyLimit =
    !isGeneralTrack && typeof freeLessonsLimit === 'number' && freeLessonsLimit > 0;
  const dailyLimitReached =
    !profile.plusActive &&
    hasDailyLimit &&
    currentProgress.lessonsToday >= freeLessonsLimit;
  const isModuleLocked = Boolean(
    resolvedModule &&
      !isMistakesMode &&
      !profile.plusActive &&
      !isModuleFree(resolvedModule.trackId, resolvedModule.axisId, resolvedModule.moduleId),
  );
  const trackedLockedModuleRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isModuleLocked || !resolvedModule) {
      trackedLockedModuleRef.current = null;
      return;
    }
    const key = `${resolvedModule.trackId}/${resolvedModule.axisId}/${resolvedModule.moduleId}`;
    if (trackedLockedModuleRef.current === key) {
      return;
    }
    trackedLockedModuleRef.current = key;
    trackEvent('locked_module_view');
  }, [isModuleLocked, resolvedModule]);
  const freeBlocked =
    dailyLimitReached &&
    selectedMode === null &&
    sessionQuestions.length === 0 &&
    !summary;
  const targetCount = 10;

  const resetInteractionForNext = () => {
    setSelectedQcmIndex(null);
    setSelectedVfAnswer(null);
    setTypedValue('');
    setCheckedResult(null);
  };

  // Reset mode selection when navigating to a different module
  useEffect(() => {
    setSelectedMode(null);
    setSessionQuestions([]);
    setCurrentIndex(0);
    resetInteractionForNext();
    setCorrectCount(0);
    setComboStreak(0);
    setMissedQuestions([]);
    setIsReviewRound(isMistakesMode);
    setSummary(null);
    setResultPaywallVisible(false);
    setTrialStarting(false);
    setTrialError(null);
    setTrialSuccessDays(null);
    setSlotConsumedOnServer(false);
    setMistakesBootstrapped(null);
    setShowWordCards(true);
    setCurrentWordIndex(0);
  }, [routeKey, isMistakesMode]);

  // Auto-start mistakes deck directly without requiring a mode pick
  useEffect(() => {
    if (!bundle || !isMistakesMode || mistakesBootstrapped === routeKey) {
      return;
    }
    if (dailyLimitReached) {
      setMistakesBootstrapped(routeKey);
      return;
    }
    const seed = `${routeKey}-mistakes-${Date.now()}`;
    const validWeak = moduleBank.filter((q) => {
      if (!VALID_QUESTION_TYPES.has(q.type)) {
        console.warn(`[Quiz] Question "${q.id}" ignorée : type inconnu "${String(q.type)}".`);
        return false;
      }
      return true;
    });
    const picked = validWeak.slice(0, targetCount);
    setSelectedMode('mixte');
    setSessionQuestions(picked.map((q) => prepareSessionItem(q, seed)));
    setCurrentIndex(0);
    resetInteractionForNext();
    setCorrectCount(0);
    setComboStreak(0);
    setMissedQuestions([]);
    setIsReviewRound(true);
    setSummary(null);
    setMistakesBootstrapped(routeKey);
  }, [bundle, dailyLimitReached, isMistakesMode, mistakesBootstrapped, moduleBank, routeKey, targetCount]);

  const startSession = async (mode: SessionMode) => {
    playTapSound();
    setSlotError(null);

    if (isModuleLocked) {
      setPlusSheetOpen(true);
      return;
    }

    if (
      !profile.plusActive &&
      !isMistakesMode &&
      hasDailyLimit &&
      typeof freeLessonsLimit === 'number' &&
      currentProgress.lessonsToday >= freeLessonsLimit
    ) {
      setSlotError(
        `Tu as atteint la limite gratuite de ${freeLessonsLimit} leçons aujourd’hui.`,
      );
      setPlusSheetOpen(true);
      return;
    }

    let consumedOnServer = false;
    if (auth.user && !isMistakesMode && !isGeneralTrack) {
      setStartingSession(true);
      try {
        const slot = await consumeServerLessonSlot();
        if (!slot.allowed && slot.reason === 'free_limit_reached') {
          if (typeof slot.nbLecons === 'number') {
            hydrateProgressFromCloud({lessonsToday: slot.nbLecons});
          }
          setSlotError(
            slot.error ??
              `Tu as atteint la limite gratuite de ${slot.limit ?? freeLessonsLimit ?? 2} leçons aujourd’hui.`,
          );
          setPlusSheetOpen(true);
          return;
        }
        if (slot.allowed && typeof slot.nbLecons === 'number') {
          consumedOnServer = true;
          hydrateProgressFromCloud({lessonsToday: slot.nbLecons});
        }
      } finally {
        setStartingSession(false);
      }
    }
    setSlotConsumedOnServer(consumedOnServer);

    const srs = getSrsStore();
    const now = Date.now();
    const seed = `${routeKey}-${mode}-${now}-${Math.random().toString(36).slice(2, 8)}`;
    const modKey = resolvedModule ? `${resolvedModule.axisId}-${resolvedModule.moduleId}` : rawModuleSlug;

    const drawn = buildQuizSession({
      bank: moduleBank,
      allBank: fieldBank.length > 0 ? fieldBank : moduleBank,
      mode,
      srsState: srs.items,
      history: srs.history,
      now,
      count: targetCount,
      moduleId: modKey,
      seed,
    });

    setSelectedMode(mode);
    setSessionQuestions(drawn.map((q) => prepareSessionItem(q, seed)));
    setCurrentIndex(0);
    resetInteractionForNext();
    setCorrectCount(0);
    setComboStreak(0);
    setMissedQuestions([]);
    setIsReviewRound(false);
    setSummary(null);
  };

  // Gently speak English prompt when entering a new question whose prompt exposes English
  const currentItem = sessionQuestions[currentIndex];
  useEffect(() => {
    if (!selectedMode || !currentItem || checkedResult || summary || freeBlocked) {
      return;
    }
    const q = currentItem.source;
    if (shouldAutoPlayAudioOnPrompt(q)) {
      const textToSpeak =
        q.audioText ?? (q.type === 'traduction' ? q.prompt : '');
      if (textToSpeak) {
        speakEnglish(textToSpeak);
      }
    }
    return () => {
      stopEnglishSpeech();
    };
  }, [selectedMode, currentIndex, currentItem, checkedResult, summary, freeBlocked]);

  // Guard against an unknown type sneaking into sessionQuestions at render time
  useEffect(() => {
    if (!currentItem) return;
    if (!VALID_QUESTION_TYPES.has(currentItem.source.type)) {
      console.warn(
        `[Quiz] Type inconnu "${String((currentItem.source as {type?: unknown}).type)}" ignoré pour "${currentItem.source.id}".`,
      );
      if (currentIndex + 1 < sessionQuestions.length) {
        setCurrentIndex((prev) => prev + 1);
      } else {
        setSessionQuestions([]);
      }
    }
  }, [currentItem, currentIndex, sessionQuestions.length]);

  const openReport = () => {
    setReportReasons([]);
    setReportDetails('');
    setReportSubmitted(false);
    setReportOpen(true);
  };

  const toggleReportReason = (reason: string) => {
    setReportReasons((prev) =>
      prev.includes(reason) ? prev.filter((r) => r !== reason) : [...prev, reason],
    );
  };

  const handleSubmitReport = (questionId: string) => {
    const payload = {
      questionId,
      reasons: reportReasons,
      details: reportDetails,
    };
    setReportSubmitted(true);

    if (auth.user) {
      void submitQuestionFeedback({
        userId: auth.user.id,
        ...payload,
      }).then((res) => {
        if (!res.ok) {
          enqueueReport({...payload, moduleId});
        }
      });
      return;
    }

    enqueueReport({...payload, moduleId});
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-surface text-on-surface max-w-md mx-auto px-page-margin py-gutter-xl justify-center">
        <Card variant="outlined">
          <p className="text-base text-dim-text text-center">
            Chargement des exercices…
          </p>
        </Card>
      </div>
    );
  }

  if (isModuleLocked && resolvedModule) {
    const preview = getModulePreview(
      resolvedModule.trackId,
      resolvedModule.axisId,
      resolvedModule.moduleId,
    );

    return (
      <div className="min-h-screen flex flex-col bg-surface text-on-surface max-w-md mx-auto px-page-margin py-gutter-lg gap-gutter-lg animate-lumo-enter">
        <header className="flex items-center justify-between gap-gutter-md">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              navigate('/parcours');
            }}
            aria-label="Retour au parcours"
            className="inline-flex items-center justify-center min-w-[48px] min-h-[48px] rounded-lg bg-card text-on-card border border-border-interactive transition-[transform,background-color] duration-150 ease-out hover:bg-surface active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime shrink-0"
          >
            <ArrowLeftIcon className="w-6 h-6" />
          </button>
          <LockBadge label="Lumo Plus" />
        </header>

        <Card variant="brand" className="flex flex-col gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span
              className="w-10 h-10 rounded-full bg-card text-dim-text border border-border-interactive/40 flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <LockIcon className="w-5 h-5" />
            </span>
            <span className="text-base font-semibold text-accent-lime tabular-nums">
              {preview
                ? `${preview.wordCount} mots dans ce module`
                : 'Module Lumo Plus'}
            </span>
          </div>
          <h1 className="text-2xl font-bold text-on-brand-indigo leading-8 text-balance">
            {resolvedModule.moduleTitle}
          </h1>
          <p className="text-base text-brand-muted leading-6 text-pretty">
            Découvre un mot offert et un aperçu du vocabulaire avant de débloquer tout le module.
          </p>
        </Card>

        {preview && (
          <>
            <section aria-label="Mot offert en exemple" className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-sm">
                <h2 className="text-lg font-bold text-on-surface">Exemple gratuit</h2>
                <Chip variant="accent">1 mot offert</Chip>
              </div>
              <Card variant="outlined" className="flex flex-col gap-gutter-sm">
                <div className="flex items-start justify-between gap-gutter-md">
                  <div className="flex flex-col gap-gutter-xs min-w-0">
                    <span className="text-xs uppercase font-bold tracking-wider text-dim-text">
                      Anglais
                    </span>
                    <p className="text-2xl font-bold text-on-card break-words">
                      {preview.sample.term_en}
                    </p>
                  </div>
                  {hasEnglishVoice && (
                    <button
                      type="button"
                      onClick={() => handleSpeak(preview.sample.term_en)}
                      aria-label={`Écouter ${preview.sample.term_en}`}
                      className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full bg-accent-lime/20 text-accent-lime border border-accent-lime/40 hover:bg-accent-lime/30 active:scale-95 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime shrink-0"
                    >
                      <VolumeIcon className="w-5 h-5" />
                    </button>
                  )}
                </div>
                <div className="flex flex-col gap-gutter-xs pt-gutter-xs border-t border-border-interactive/40">
                  <span className="text-xs uppercase font-bold tracking-wider text-dim-text">
                    Français
                  </span>
                  <p className="text-lg font-semibold text-on-card">
                    {preview.sample.term_fr}
                  </p>
                </div>
                <div className="flex flex-col gap-gutter-xs pt-gutter-xs border-t border-border-interactive/40 bg-surface/60 rounded-md p-gutter-md">
                  <span className="text-xs uppercase font-bold tracking-wider text-dim-text">
                    Exemple
                  </span>
                  <p className="text-base text-dim-text leading-6">
                    {preview.sample.example}
                  </p>
                </div>
              </Card>
            </section>

            <section aria-label="Aperçu des mots du module" className="flex flex-col gap-gutter-sm">
              <h2 className="text-lg font-bold text-on-surface">
                Aperçu ({preview.previewTerms.length} mots sur {preview.wordCount})
              </h2>
              <Card variant="base" className="p-0 overflow-hidden divide-y divide-border-interactive/30">
                <ul className="divide-y divide-border-interactive/30">
                  {preview.previewTerms.slice(0, 5).map((termEn) => (
                    <li
                      key={termEn}
                      className="flex items-center justify-between gap-gutter-md min-h-[48px] px-gutter-lg py-gutter-sm"
                    >
                      <span className="text-base font-semibold text-on-card">
                        {termEn}
                      </span>
                      <span
                        aria-label="Traduction réservée à Lumo Plus"
                        className="text-base font-bold text-dim-text tracking-widest shrink-0"
                      >
                        •••
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          </>
        )}

        <div className="flex flex-col gap-gutter-sm pt-gutter-xs pb-gutter-lg">
          {pendingPayment ? (
            <Card variant="warning" className="flex flex-col gap-gutter-sm" role="status">
              <div className="flex items-center gap-gutter-sm">
                <ClockIcon className="w-5 h-5 text-warning shrink-0" />
                <span className="text-lg font-bold text-on-card">
                  En attente de vérification
                </span>
              </div>
              <p className="text-base text-on-card leading-6">
                Demande {getPlanLabel(pendingPayment.plan)} ({formatFcfa(pendingPayment.montant)}) en cours de vérification.
              </p>
              <SecondaryButton
                onClick={() => {
                  playTapSound();
                  setPlusSheetOpen(true);
                }}
              >
                Vérifier le statut
              </SecondaryButton>
            </Card>
          ) : (
            <PrimaryButton
              onClick={() => {
                playTapSound();
                setPlusSheetOpen(true);
              }}
              icon={<SparklesIcon className="w-5 h-5 shrink-0" />}
            >
              Débloquer avec Lumo Plus
            </PrimaryButton>
          )}
          <SecondaryButton
            onClick={() => {
              playTapSound();
              navigate('/parcours');
            }}
          >
            Retour au parcours
          </SecondaryButton>
        </div>

        <LumoPlusSheet
          open={plusSheetOpen}
          onClose={() => setPlusSheetOpen(false)}
          trigger="locked_module"
        />
      </div>
    );
  }

  if (freeBlocked) {
    return (
      <div className="min-h-screen flex flex-col bg-surface text-on-surface max-w-md mx-auto px-page-margin py-gutter-xl justify-center gap-gutter-lg animate-lumo-enter">
        <Card variant="brand" className="flex flex-col gap-gutter-md">
          <Chip
            variant="brand"
            icon={<SparklesIcon className="w-4 h-4 text-accent-lime shrink-0" />}
            className="self-start !px-0 !border-0 text-accent-lime"
          >
            Limite gratuite atteinte ({freeLessonsLimit} / {freeLessonsLimit} leçons)
          </Chip>
          <h1 className="text-2xl font-bold text-on-brand-indigo leading-8 text-balance">
            Continue d&apos;apprendre l&apos;anglais et ta filière
          </h1>
          <p className="text-base text-brand-muted leading-6 text-pretty">
            L&apos;offre gratuite donne accès à {freeLessonsLimit ?? 0} leçons par jour. Passe à Lumo Plus pour débloquer tous les quiz et modules pour {weeklyPriceLabel}.
          </p>
          {pendingPayment ? (
            <Card variant="warning" className="flex flex-col gap-gutter-xs" role="status">
              <p className="text-base font-bold text-on-card">
                En attente de vérification
              </p>
              <p className="text-base text-on-card">
                Demande {getPlanLabel(pendingPayment.plan)} ({formatFcfa(pendingPayment.montant)}) en cours de vérification.
              </p>
            </Card>
          ) : (
            <PrimaryButton
              onClick={() => {
                playTapSound();
                setPlusSheetOpen(true);
              }}
              icon={<SparklesIcon className="w-5 h-5 shrink-0" />}
            >
              Aller à Plus · {weeklyPriceLabel}
            </PrimaryButton>
          )}
          <SecondaryButton
            onClick={() => {
              playTapSound();
              navigate('/parcours');
            }}
          >
            Retour au parcours
          </SecondaryButton>
        </Card>

        <LumoPlusSheet
          open={plusSheetOpen}
          onClose={() => setPlusSheetOpen(false)}
          trigger="locked_module"
        />
      </div>
    );
  }

  // Word cards view before module quiz
  if (!isMistakesMode && showWordCards && moduleWords.length > 0 && selectedMode === null) {
    const word = moduleWords[currentWordIndex];
    const isLastCard = currentWordIndex === moduleWords.length - 1;

    return (
      <div className="min-h-screen flex flex-col justify-between gap-gutter-lg bg-surface text-on-surface max-w-md mx-auto px-page-margin py-gutter-lg animate-lumo-enter">
        <header className="flex items-center gap-gutter-md">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              navigate('/parcours');
            }}
            aria-label="Retour au parcours"
            className="inline-flex items-center justify-center min-w-[48px] min-h-[48px] rounded-lg bg-card text-on-card border border-border-interactive transition-[transform,background-color] duration-150 ease-out hover:bg-surface active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime shrink-0"
          >
            <ArrowLeftIcon className="w-6 h-6" />
          </button>
          <div className="flex flex-col min-w-0 flex-1">
            <p className="text-base font-semibold text-accent-text truncate">
              {resolvedModule?.moduleTitle ?? 'Nouveaux mots'}
            </p>
            <p className="text-xs text-dim-text tabular-nums">
              Mot {currentWordIndex + 1} sur {moduleWords.length}
            </p>
          </div>
          <Chip variant="accent" className="tabular-nums">
            {Math.round(((currentWordIndex + 1) / moduleWords.length) * 100)}%
          </Chip>
        </header>

        <main className="flex-1 flex flex-col justify-center items-center gap-gutter-lg">
          <Card variant="outlined" className="w-full flex flex-col gap-gutter-md p-gutter-lg shadow-lg animate-lumo-pop">
            <div className="flex items-start justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="text-xs uppercase font-bold tracking-wider text-dim-text">Anglais</span>
                <h2 className="text-3xl font-bold text-on-card tracking-tight">
                  {word.term_en}
                </h2>
              </div>
              {hasEnglishVoice && (
                <button
                  type="button"
                  onClick={() => handleSpeak(word.term_en)}
                  aria-label={`Écouter ${word.term_en}`}
                  className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-accent-lime/20 text-accent-lime border border-accent-lime/40 hover:bg-accent-lime/30 active:scale-95 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime shrink-0"
                >
                  <VolumeIcon className="w-6 h-6" />
                </button>
              )}
            </div>

            <div className="flex flex-col gap-gutter-xs pt-gutter-xs border-t border-border-interactive/40">
              <span className="text-xs uppercase font-bold tracking-wider text-dim-text">Français</span>
              <p className="text-xl font-semibold text-on-card">
                {word.term_fr}
              </p>
            </div>

            {(word.definition_en || word.explanation_fr) && (
              <div className="flex flex-col gap-gutter-xs pt-gutter-xs border-t border-border-interactive/40">
                <span className="text-xs uppercase font-bold tracking-wider text-dim-text">
                  {word.definition_en ? 'Définition (EN)' : 'Explication'}
                </span>
                <p className="text-base text-dim-text leading-relaxed">
                  {word.definition_en || word.explanation_fr}
                </p>
              </div>
            )}

            {(word.example_en || word.example_fr) && (
              <div className="flex flex-col gap-gutter-xs pt-gutter-xs border-t border-border-interactive/40 bg-surface/60 rounded-md p-gutter-md">
                <span className="text-xs uppercase font-bold tracking-wider text-dim-text">Exemple</span>
                {word.example_en && (
                  <p className="text-base font-medium text-on-card italic">
                    &ldquo;{word.example_en}&rdquo;
                  </p>
                )}
                {word.example_fr && (
                  <p className="text-sm text-dim-text">
                    {word.example_fr}
                  </p>
                )}
              </div>
            )}
          </Card>
        </main>

        <footer className="flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-md">
            <SecondaryButton
              disabled={currentWordIndex === 0}
              onClick={() => {
                playTapSound();
                setCurrentWordIndex((prev) => Math.max(0, prev - 1));
              }}
            >
              Précédent
            </SecondaryButton>
            {!isLastCard ? (
              <PrimaryButton
                onClick={() => {
                  playTapSound();
                  setCurrentWordIndex((prev) => Math.min(moduleWords.length - 1, prev + 1));
                }}
              >
                Suivant
              </PrimaryButton>
            ) : (
              <PrimaryButton
                onClick={() => {
                  playTapSound();
                  setShowWordCards(false);
                }}
              >
                Commencer le quiz
              </PrimaryButton>
            )}
          </div>
          {isLastCard && (
            <TextButton
              onClick={() => {
                playTapSound();
                setShowWordCards(false);
              }}
              className="text-center text-dim-text hover:text-on-surface"
            >
              Passer directement au quiz
            </TextButton>
          )}
        </footer>
      </div>
    );
  }

  // Session mode chooser before starting a regular module
  if (!isMistakesMode && selectedMode === null) {
    if (!resolvedModule || moduleBank.length === 0) {
      return (
        <div className="min-h-screen flex flex-col bg-surface text-on-surface max-w-md mx-auto px-page-margin py-gutter-xl justify-center">
          <EmptyState
            title="Aucune question disponible"
            description={
              resolvedModule
                ? `Le module « ${resolvedModule.moduleTitle} » ne contient pas encore de questions actives.`
                : 'Ce module est introuvable ou ne contient aucune question.'
            }
            action={
              <SecondaryButton onClick={() => navigate('/parcours')}>
                Retour au parcours
              </SecondaryButton>
            }
          />
        </div>
      );
    }

    const availability = getModeAvailability(
      moduleBank,
      fieldBank.length > 0 ? fieldBank : moduleBank,
    );
    const activeTrackLabel =
      TRACK_LABELS[(resolvedModule.trackId as keyof typeof TRACK_LABELS) ?? 'informatique'] ??
      'Ta filière';
    const sessionCountPreview = Math.min(targetCount, availability.mixte);

    return (
      <div className="min-h-screen flex flex-col justify-between gap-gutter-lg bg-surface text-on-surface max-w-md mx-auto px-page-margin py-gutter-lg animate-lumo-enter">
        <header className="flex items-center gap-gutter-md">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              navigate('/parcours');
            }}
            aria-label="Retour au parcours"
            className="inline-flex items-center justify-center min-w-[48px] min-h-[48px] rounded-lg bg-card text-on-card border border-border-interactive transition-[transform,background-color] duration-150 ease-out hover:bg-surface active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime shrink-0"
          >
            <ArrowLeftIcon className="w-6 h-6" />
          </button>
          <div className="flex flex-col min-w-0">
            <p className="text-base font-semibold text-accent-text truncate">
              {activeTrackLabel} · {resolvedModule.axisTitle}
            </p>
            <h1 className="text-lg font-bold text-on-surface leading-6 truncate">
              {resolvedModule.moduleTitle}
            </h1>
          </div>
        </header>

        <main className="flex-1 flex flex-col gap-gutter-lg">
          <section aria-labelledby="mode-mixte-heading" className="flex flex-col gap-gutter-md">
            <Card variant="brand" className="flex flex-col gap-gutter-md animate-lumo-pop">
              <div className="flex items-center justify-between gap-gutter-md">
                <h2
                  id="mode-mixte-heading"
                  className="text-2xl font-bold text-on-brand-indigo leading-8"
                >
                  Session mixte
                </h2>
                <Chip variant="brand" className="text-accent-lime tabular-nums shrink-0">
                  {sessionCountPreview} q.
                </Chip>
              </div>
              {slotError && (
                <Card variant="warning" role="alert">
                  <p className="text-base text-on-card leading-6">{slotError}</p>
                </Card>
              )}
              <PrimaryButton
                loading={startingSession}
                loadingLabel="Vérification…"
                onClick={() => void startSession('mixte')}
              >
                Commencer
              </PrimaryButton>
            </Card>
          </section>

          <section aria-labelledby="mode-par-type-heading" className="flex flex-col gap-gutter-sm">
            <h2
              id="mode-par-type-heading"
              className="text-lg font-bold text-dim-text"
            >
              Par type
            </h2>

            <div className="flex flex-col gap-gutter-sm">
              <button
                type="button"
                disabled={availability.questions === 0 || startingSession}
                onClick={() => void startSession('questions')}
                className="w-full min-h-[56px] px-gutter-lg py-gutter-md rounded-lg bg-card text-on-card border border-border-interactive flex items-center justify-between gap-gutter-md text-left transition-[transform,border-color,background-color] duration-150 hover:border-accent-lime active:scale-[0.98] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime"
              >
                <span className="text-lg font-bold text-on-card">QCM &amp; Vrai/Faux</span>
                <span className="text-base font-bold text-accent-text tabular-nums shrink-0">
                  {availability.questions}
                </span>
              </button>

              <button
                type="button"
                disabled={availability.traduction === 0 || startingSession}
                onClick={() => void startSession('traduction')}
                className="w-full min-h-[56px] px-gutter-lg py-gutter-md rounded-lg bg-card text-on-card border border-border-interactive flex items-center justify-between gap-gutter-md text-left transition-[transform,border-color,background-color] duration-150 hover:border-accent-lime active:scale-[0.98] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime"
              >
                <span className="text-lg font-bold text-on-card">Traduction</span>
                <span className="text-base font-bold text-accent-text tabular-nums shrink-0">
                  {availability.traduction}
                </span>
              </button>

              <button
                type="button"
                disabled={availability.completer === 0 || startingSession}
                onClick={() => void startSession('completer')}
                className="w-full min-h-[56px] px-gutter-lg py-gutter-md rounded-lg bg-card text-on-card border border-border-interactive flex items-center justify-between gap-gutter-md text-left transition-[transform,border-color,background-color] duration-150 hover:border-accent-lime active:scale-[0.98] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime"
              >
                <span className="text-lg font-bold text-on-card">Compléter</span>
                <span className="text-base font-bold text-accent-text tabular-nums shrink-0">
                  {availability.completer}
                </span>
              </button>
            </div>
          </section>
        </main>

        <LumoPlusSheet
          open={plusSheetOpen}
          onClose={() => setPlusSheetOpen(false)}
        />
      </div>
    );
  }

  if (sessionQuestions.length === 0) {
    return (
      <div className="min-h-screen flex flex-col bg-surface text-on-surface max-w-md mx-auto px-page-margin py-gutter-xl justify-center">
        <EmptyState
          title={isMistakesMode ? 'Aucun mot raté à revoir' : 'Aucune question disponible'}
          description={
            isMistakesMode
              ? 'Bravo ! Tous tes mots ratés ont été maîtrisés.'
              : 'Aucune question active trouvée pour ce mode dans ce module.'
          }
          action={
            <SecondaryButton
              onClick={() => {
                if (isMistakesMode) {
                  navigate('/parcours');
                } else {
                  setSelectedMode(null);
                }
              }}
            >
              {isMistakesMode ? 'Retour au parcours' : 'Choisir un autre mode'}
            </SecondaryButton>
          }
        />
      </div>
    );
  }

  if (summary) {
    const streakLabel = `${summary.newStreak} ${summary.newStreak > 1 ? 'jours' : 'jour'}`;
    const goalUnit = summary.dailyGoal > 1 ? 'leçons' : 'leçon';
    const hasMistakes = missedQuestions.length > 0;
    const hasConfirmedPayment = auth.payments.some((p) => p.status === 'confirmé');
    const trialEligible = isTrialEligible({
      lessonsDone: currentProgress.lessonsDone,
      subscription: auth.subscription,
      hasConfirmedPayment,
      hasPendingPayment: Boolean(pendingPayment),
    });

    const handleStartTrialClick = async () => {
      playTapSound();
      setTrialError(null);
      if (!auth.user) {
        setPendingTrialAfterAuth(true);
        disablePreviewBypass();
        return;
      }
      setTrialStarting(true);
      try {
        const res = await activatePlusTrial();
        if (!res.ok) {
          setTrialError(res.error ?? 'Impossible de démarrer l’essai gratuit.');
          return;
        }
        setTrialSuccessDays(res.trialDays ?? TRIAL_DAYS_DEFAULT);
      } finally {
        setTrialStarting(false);
      }
    };

    return (
      <div className="min-h-screen flex flex-col justify-between gap-gutter-xl bg-surface text-on-surface max-w-md mx-auto px-page-margin py-gutter-xl animate-lumo-enter">
        <header className="flex flex-col items-center text-center gap-gutter-md pt-gutter-sm">
          <div className="relative flex items-center justify-center" aria-hidden="true">
            {[
              {tx: '-68px', ty: '-48px', delay: '60ms', bg: 'bg-accent-lime'},
              {tx: '70px', ty: '-44px', delay: '90ms', bg: 'bg-success'},
              {tx: '-56px', ty: '34px', delay: '120ms', bg: 'bg-warning'},
              {tx: '62px', ty: '32px', delay: '150ms', bg: 'bg-accent-lime'},
              {tx: '-18px', ty: '-72px', delay: '80ms', bg: 'bg-success'},
              {tx: '22px', ty: '-70px', delay: '110ms', bg: 'bg-warning'},
              {tx: '-82px', ty: '-4px', delay: '140ms', bg: 'bg-success'},
              {tx: '84px', ty: '-6px', delay: '130ms', bg: 'bg-accent-lime'},
            ].map((dot, idx) => (
              <span
                key={idx}
                className={`lumo-confetti-dot absolute w-3 h-3 rounded-sm pointer-events-none ${dot.bg}`}
                style={{
                  '--tx': dot.tx,
                  '--ty': dot.ty,
                  animationDelay: dot.delay,
                } as CSSProperties}
              />
            ))}
            <div className="w-24 h-24 rounded-xl bg-brand-indigo flex items-center justify-center shrink-0 animate-lumo-victory animate-lumo-glow relative z-10">
              <LightbulbIcon className="w-14 h-14 text-accent-lime" />
            </div>
          </div>
          <h1 className="text-[28px] leading-[34px] font-bold text-on-surface text-balance animate-lumo-enter">
            {isReviewRound ? 'Mots révisés !' : 'Leçon terminée !'}
          </h1>
        </header>

        <main className="flex-1 flex flex-col gap-gutter-lg">
          <section
            aria-label="Résultats de la leçon"
            className="grid grid-cols-3 gap-gutter-sm items-stretch"
          >
            <Card
              variant="outlined"
              className="h-full p-gutter-md flex flex-col items-center justify-between text-center gap-gutter-xs min-w-0 animate-lumo-pop"
              style={{animationDelay: '100ms'}}
            >
              <span className="text-2xl font-bold text-accent-text tabular-nums">
                +{summary.earnedXP}
              </span>
              <span className="text-base font-medium text-dim-text text-balance">
                XP
              </span>
            </Card>

            <Card
              variant="outlined"
              className="h-full p-gutter-md flex flex-col items-center justify-between text-center gap-gutter-xs min-w-0 animate-lumo-pop"
              style={{animationDelay: '180ms'}}
            >
              <span className="text-2xl font-bold text-success tabular-nums">
                {summary.correctCount}
              </span>
              <span className="text-base font-medium text-dim-text text-balance">
                Justes
              </span>
            </Card>

            <Card
              variant="outlined"
              className="h-full p-gutter-md flex flex-col items-center justify-between text-center gap-gutter-xs min-w-0 animate-lumo-pop"
              style={{animationDelay: '260ms'}}
            >
              <span className="text-2xl font-bold text-accent-text tabular-nums">
                {streakLabel}
              </span>
              <span className="text-base font-medium text-dim-text text-balance">
                Série
              </span>
            </Card>
          </section>

          <Card
            variant="brand"
            className="flex items-center justify-between gap-gutter-md"
          >
            <div className="flex flex-col gap-gutter-xs min-w-0">
              <h2 className="text-lg font-bold text-on-brand-indigo">
                Ton objectif du jour
              </h2>
              <p className="text-base text-brand-muted tabular-nums">
                {summary.lessonsToday} / {summary.dailyGoal} {goalUnit} aujourd&apos;hui
              </p>
            </div>

            <ProgressRing
              value={summary.lessonsToday}
              max={summary.dailyGoal}
              size={64}
              label={`${summary.lessonsToday} / ${summary.dailyGoal}`}
              ariaLabel={`Objectif du jour : ${summary.lessonsToday} sur ${summary.dailyGoal}`}
            />
          </Card>

          <p className="text-base text-dim-text text-center text-pretty">
            {hasMistakes
              ? 'Revois tes erreurs maintenant — elles reviendront aussi automatiquement plus tard.'
              : 'Sans faute ! Chaque mot est bien ancré.'}
          </p>

          {!profile.plusActive && pendingPayment && (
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
              <SecondaryButton
                onClick={() => {
                  playTapSound();
                  setPlusSheetOpen(true);
                }}
              >
                Vérifier le statut
              </SecondaryButton>
            </Card>
          )}

          {trialSuccessDays !== null && (
            <Card variant="success" className="flex flex-col gap-gutter-xs" role="status">
              <div className="flex items-center gap-gutter-xs">
                <CheckIcon className="w-5 h-5 text-success shrink-0" />
                <h2 className="text-lg font-bold text-on-success-surface">
                  Essai gratuit activé !
                </h2>
              </div>
              <p className="text-base text-on-success-surface leading-6">
                Tu profites de Lumo Plus pendant {trialSuccessDays} jours. Tous les modules de ta filière sont débloqués.
              </p>
            </Card>
          )}

          {!profile.plusActive && !pendingPayment && trialEligible && trialSuccessDays === null && (
            <Card
              variant="brand"
              className="flex flex-col gap-gutter-sm"
              aria-label="Essai gratuit Lumo Plus"
            >
              <div className="flex items-center gap-gutter-xs">
                <SparklesIcon className="w-5 h-5 text-accent-lime shrink-0" />
                <h2 className="text-lg font-bold text-on-brand-indigo">
                  Essaie Lumo Plus {TRIAL_DAYS_DEFAULT} jours, gratuit
                </h2>
              </div>
              <p className="text-base text-brand-muted leading-6 text-pretty">
                {auth.user
                  ? 'Débloque tous les modules de ta filière pendant 3 jours, sans carte bancaire ni engagement.'
                  : 'Crée un compte gratuit pour démarrer tes 3 jours d’essai. Ton essai démarrera juste après la connexion.'}
              </p>
              {trialError && (
                <Card variant="error" role="alert">
                  <p className="text-base text-on-error-surface leading-6">{trialError}</p>
                </Card>
              )}
              <PrimaryButton
                loading={trialStarting}
                loadingLabel="Activation…"
                onClick={() => void handleStartTrialClick()}
                icon={<SparklesIcon className="w-5 h-5 shrink-0" />}
              >
                {auth.user ? 'Démarrer l’essai gratuit' : 'Créer un compte'}
              </PrimaryButton>
            </Card>
          )}

          {!profile.plusActive && !pendingPayment && !trialEligible && resultPaywallVisible && (() => {
            const wording = buildPaywallWording({
              generalWordsLearned: countLearnedGeneralWords(srs.items, bundle?.allQuestions),
              fieldWordsAvailable: getFieldWordsCount(activeRouteTrack, bundle?.allQuestions, devMode),
              dailyPriceFcfa: getLowestDailyPriceFcfa(),
              trackId: activeRouteTrack,
              trialEnded: auth.subscription.status === 'expiré',
            });
            return (
              <Card
                variant="outlined"
                className="flex flex-col gap-gutter-sm"
                aria-label="Découvrir Lumo Plus"
              >
                <div className="flex items-start justify-between gap-gutter-sm">
                  <div className="flex items-center gap-gutter-xs">
                    <SparklesIcon className="w-5 h-5 text-accent-text shrink-0" />
                    <h2 className="text-lg font-bold text-on-card">
                      {wording.headline}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setResultPaywallVisible(false);
                    }}
                    aria-label="Fermer la suggestion"
                    className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] -mt-2 -mr-2 rounded-full text-dim-text hover:text-on-card hover:bg-surface/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime shrink-0"
                  >
                    <CloseIcon className="w-5 h-5" />
                  </button>
                </div>
                <p className="text-base text-on-card leading-6 text-pretty">
                  {wording.body}
                </p>
                <p className="text-base text-dim-text leading-6 tabular-nums">
                  {wording.priceLine}
                </p>
                <div className="flex flex-col gap-gutter-xs pt-gutter-xs">
                  <SecondaryButton
                    onClick={() => {
                      playTapSound();
                      setPlusSheetOpen(true);
                    }}
                    icon={<SparklesIcon className="w-5 h-5 text-accent-text shrink-0" />}
                  >
                    Voir les offres Lumo Plus
                  </SecondaryButton>
                  <TextButton
                    onClick={() => {
                      playTapSound();
                      setResultPaywallVisible(false);
                    }}
                  >
                    Plus tard
                  </TextButton>
                </div>
              </Card>
            );
          })()}

          <div className="flex flex-col gap-gutter-md">
            <PrimaryButton
              onClick={() => {
                playTapSound();
                navigate('/parcours');
              }}
            >
              Continuer
            </PrimaryButton>
            {hasMistakes ? (
              <SecondaryButton
                onClick={() => {
                  playTapSound();
                  setSessionQuestions(missedQuestions);
                  setMissedQuestions([]);
                  setIsReviewRound(true);
                  setCurrentIndex(0);
                  resetInteractionForNext();
                  setCorrectCount(0);
                  setComboStreak(0);
                  setSummary(null);
                }}
              >
                Revoir mes erreurs ({missedQuestions.length})
              </SecondaryButton>
            ) : (
              <SecondaryButton disabled>
                Sans faute ! Aucune erreur
              </SecondaryButton>
            )}
          </div>
        </main>

        <LumoPlusSheet
          open={plusSheetOpen}
          onClose={() => setPlusSheetOpen(false)}
          trigger="lesson_result"
        />
      </div>
    );
  }

  const item = currentItem;
  if (!item || !VALID_QUESTION_TYPES.has(item.source.type)) {
    return null;
  }

  const question = item.source;
  const sessionXp = correctCount * 10;
  const axisTitle = resolvedModule?.axisTitle ?? question.axis;
  const activeTrackLabel =
    TRACK_LABELS[(resolvedModule?.trackId as keyof typeof TRACK_LABELS) ?? 'informatique'] ??
    'Ta filière';

  const isAnswerReady =
    question.type === 'qcm'
      ? selectedQcmIndex !== null
      : question.type === 'vrai_faux'
        ? selectedVfAnswer !== null
        : typedValue.trim().length > 0;

  const finalizeQuestionResult = (
    isCorrect: boolean,
    expectedDisplay: string,
    correctIndex?: number,
  ) => {
    const nextSrs = recordSrsAnswer(question.id, isCorrect, Date.now());
    const updatedItem = nextSrs.items[question.id];
    if (updatedItem) {
      void pushSingleSrsAnswer(
        auth.user?.id ?? null,
        question.id,
        updatedItem,
        isCorrect,
      ).then(() => refreshPendingSyncCount());
    }
    if (!profile.plusActive && !isReviewRound) {
      recordFreeWordUsed();
    }
    if (isCorrect) {
      playCorrectSound();
      setCorrectCount((prev) => prev + 1);
      setComboStreak((prev) => prev + 1);
    } else {
      playWrongSound();
      setComboStreak(0);
      setMissedQuestions((prev) =>
        prev.some((m) => m.source.id === question.id) ? prev : [...prev, item],
      );
    }
    setCheckedResult({
      correct: isCorrect,
      expectedDisplay,
      correctIndex,
    });
  };

  const handleVerify = () => {
    if (!isAnswerReady || checkedResult) {
      return;
    }

    if (question.type === 'qcm') {
      if (selectedQcmIndex === null) return;
      const correctIndex = item.correctChoiceIndex ?? question.answer_index;
      const isCorrect = selectedQcmIndex === correctIndex;
      const expectedDisplay = item.shuffledChoices[correctIndex] ?? '';
      finalizeQuestionResult(isCorrect, expectedDisplay, correctIndex);
      return;
    }

    if (question.type === 'vrai_faux') {
      if (selectedVfAnswer === null) return;
      const isCorrect = selectedVfAnswer === question.answer;
      const expectedDisplay = question.answer ? 'Vrai' : 'Faux';
      finalizeQuestionResult(isCorrect, expectedDisplay);
      return;
    }

    if (question.type === 'traduction' || question.type === 'completer') {
      const isCorrect = isAcceptedAnswer(typedValue, question.accepted_answers);
      const expectedDisplay = question.accepted_answers[0] ?? '';
      finalizeQuestionResult(isCorrect, expectedDisplay);
    }
  };

  const handleContinue = () => {
    playTapSound();
    stopEnglishSpeech();
    if (currentIndex + 1 < sessionQuestions.length) {
      setCurrentIndex((prev) => prev + 1);
      resetInteractionForNext();
      return;
    }

    playCompleteSound();
    const totalModulesInAxis = resolvedModule?.totalModulesInAxis ?? 3;
    const axisId = resolvedModule?.axisId ?? (question.axis as AxisId);
    const fullModuleId = resolvedModule
      ? `${resolvedModule.axisId}-${resolvedModule.moduleId}`
      : rawModuleSlug;

    const {earnedXP, next} = completeLessonProgress({
      moduleId: fullModuleId,
      axisId,
      totalModulesInAxis,
      correctCount,
      incrementDailyCount: !slotConsumedOnServer,
    });
    trackEvent('lesson_done');

    const shouldShowSoftPaywall = canShowLessonResultPaywall({
      plusActive: profile.plusActive,
      hasPendingPayment: Boolean(pendingPayment),
    });
    if (shouldShowSoftPaywall) {
      markLessonResultPaywallShown();
    }
    setResultPaywallVisible(shouldShowSoftPaywall);

    setSummary({
      earnedXP,
      correctCount,
      totalCount: sessionQuestions.length,
      newStreak: next.streak,
      lessonsToday: next.lessonsToday,
      dailyGoal: profile.dailyGoal,
    });
  };

  const renderQuestionScreen = () => {
    switch (question.type) {
      case 'qcm':
        return (
          <QcmQuestionView
            question={question}
            choices={item.shuffledChoices}
            selectedIndex={selectedQcmIndex}
            checkedResult={checkedResult}
            onSelect={setSelectedQcmIndex}
          />
        );
      case 'vrai_faux':
        return (
          <VraiFauxQuestionView
            question={question}
            selectedAnswer={selectedVfAnswer}
            checkedResult={checkedResult}
            onSelect={setSelectedVfAnswer}
          />
        );
      case 'traduction':
        return (
          <TraductionQuestionView
            question={question}
            value={typedValue}
            checkedResult={checkedResult}
            onChange={setTypedValue}
            onSubmit={handleVerify}
          />
        );
      case 'completer':
        return (
          <CompleterQuestionView
            question={question}
            value={typedValue}
            checkedResult={checkedResult}
            onChange={setTypedValue}
            onSubmit={handleVerify}
          />
        );
      default:
        console.warn(`[Quiz] Type de question inconnu : "${String((question as {type?: unknown}).type)}"`);
        return null;
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between gap-gutter-lg bg-surface text-on-surface max-w-md mx-auto px-page-margin py-gutter-lg">
      <header className="flex items-center gap-gutter-md">
        <button
          type="button"
          onClick={() => {
            playTapSound();
            stopEnglishSpeech();
            if (isMistakesMode) {
              navigate('/parcours');
            } else {
              setSelectedMode(null);
            }
          }}
          aria-label={isMistakesMode ? 'Fermer la révision' : 'Changer de mode ou quitter'}
          className="inline-flex items-center justify-center min-w-[48px] min-h-[48px] rounded-lg bg-card text-on-card border border-border-interactive transition-[transform,background-color] duration-150 ease-out hover:bg-surface active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime shrink-0"
        >
          <CloseIcon className="w-6 h-6" />
        </button>

        <div className="flex-1 min-w-0">
          <ProgressBar
            value={currentIndex + (checkedResult ? 1 : 0)}
            max={sessionQuestions.length}
          />
        </div>

        <Chip
          key={`xp-${sessionXp}`}
          variant="accent"
          ariaLabel={`Points gagnés : ${sessionXp} XP`}
          icon={<BoltIcon className="w-4 h-4 shrink-0" />}
          className={sessionXp > 0 ? 'animate-lumo-pop' : ''}
        >
          {sessionXp} XP
        </Chip>
      </header>

      <main
        key={`${question.id}-${currentIndex}`}
        className={[
          'flex-1 flex flex-col gap-gutter-lg pt-gutter-sm animate-lumo-enter',
          checkedResult && !checkedResult.correct ? 'animate-lumo-shake' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
          <p className="text-base font-medium text-dim-text">
            {isMistakesMode
              ? 'Mots ratés · '
              : isReviewRound
                ? 'Révision · '
                : selectedMode
                  ? `${SESSION_MODE_LABELS[selectedMode]} · `
                  : ''}
            {activeTrackLabel} · {axisTitle} · {LEVEL_LABELS[question.level]}
          </p>
          {comboStreak >= 2 && (
            <Chip
              variant="success"
              icon={<StreakIcon className="w-4 h-4 shrink-0" />}
              className="animate-lumo-pop"
            >
              {comboStreak} d&apos;affilée
            </Chip>
          )}
        </div>

        {renderQuestionScreen()}

        <button
          type="button"
          onClick={() => {
            playTapSound();
            openReport();
          }}
          className="self-start inline-flex items-center gap-gutter-xs min-h-[48px] px-gutter-xs text-base font-medium text-dim-text hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime rounded-sm"
        >
          <FlagIcon className="w-4 h-4 shrink-0" />
          <span>Signaler une erreur</span>
        </button>
      </main>

      <footer className="pt-gutter-sm pb-gutter-xs">
        <PrimaryButton
          disabled={!isAnswerReady || Boolean(checkedResult)}
          onClick={handleVerify}
        >
          Vérifier
        </PrimaryButton>
      </footer>

      {checkedResult && (
        <BottomSheet
          open
          tone={checkedResult.correct ? 'success' : 'error'}
          title={checkedResult.correct ? 'Bravo !' : 'Pas tout à fait'}
          statusLabel={checkedResult.correct ? 'Correct' : 'Incorrect'}
        >
          {!checkedResult.correct && (
            <p className="font-semibold text-base text-on-error-surface break-words">
              Bonne réponse : {checkedResult.expectedDisplay}
            </p>
          )}

          <p className="text-base leading-6 text-pretty">{question.explanation_fr}</p>

          {(question.audioText || question.exampleEn || question.example_en) && (
            <button
              type="button"
              onClick={() =>
                speakEnglish(
                  question.exampleEn ?? question.example_en ?? question.audioText ?? '',
                  {force: true},
                )
              }
              aria-label="Réécouter"
              title="Réécouter"
              className="self-start inline-flex items-center justify-center w-12 h-12 rounded-full bg-surface text-on-surface border border-border-interactive transition-[transform,border-color] duration-150 hover:border-accent-lime active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime"
            >
              <VolumeIcon className="w-6 h-6 shrink-0" />
            </button>
          )}

          {!checkedResult.correct && (
            <p className="text-base text-dim-text text-pretty">
              Ce mot reviendra automatiquement dans tes prochaines séances et dans « Mots ratés ».
            </p>
          )}

          <PrimaryButton onClick={handleContinue}>Continuer</PrimaryButton>
        </BottomSheet>
      )}

      <BottomSheet
        open={reportOpen}
        title="Signaler une erreur"
        onClose={() => setReportOpen(false)}
      >
        {!reportSubmitted ? (
          <div className="flex flex-col gap-gutter-md">
            <p className="text-base text-dim-text tabular-nums">
              Question n° {question.id}
            </p>

            <div
              className="flex flex-wrap gap-gutter-sm"
              role="group"
              aria-label="Motif du signalement"
            >
              {REPORT_REASONS.map((reason) => (
                <Chip
                  key={reason}
                  selected={reportReasons.includes(reason)}
                  onClick={() => toggleReportReason(reason)}
                >
                  {reason}
                </Chip>
              ))}
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="report-details" className="sr-only">
                Précisions facultatives
              </label>
              <textarea
                id="report-details"
                rows={3}
                maxLength={140}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Dis-nous ce qui ne va pas (facultatif)"
                className="w-full p-gutter-md rounded-lg bg-surface text-on-surface placeholder:text-dim-text border border-border-interactive text-base leading-6 focus:outline-none focus:border-accent-lime focus-visible:ring-2 focus-visible:ring-accent-lime resize-none"
              />
              <div className="flex items-center justify-end">
                <span className="text-base text-dim-text tabular-nums">
                  {reportDetails.length} / 140
                </span>
              </div>
            </div>

            <div className="flex flex-col items-center gap-gutter-sm pt-gutter-xs">
              <PrimaryButton onClick={() => handleSubmitReport(question.id)}>
                Envoyer
              </PrimaryButton>
              <TextButton onClick={() => setReportOpen(false)}>
                Annuler
              </TextButton>
              <p className="text-base text-dim-text text-center">
                Envoyé dès que tu as internet
              </p>
            </div>
          </div>
        ) : (
          <div
            role="status"
            aria-live="polite"
            className="py-gutter-md flex flex-col items-center text-center gap-gutter-lg"
          >
            <div
              className="w-16 h-16 rounded-full bg-success-surface border border-success text-success flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <CheckIcon className="w-8 h-8" />
            </div>
            <p className="text-2xl font-bold text-on-card">Merci, on vérifie</p>
            <PrimaryButton onClick={() => setReportOpen(false)}>
              Continuer
            </PrimaryButton>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
