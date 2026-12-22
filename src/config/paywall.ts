import {APP_CONFIG, formatFcfa, type PlanConfig} from './appConfig';
import {normalizeContentFieldId} from './content';
import {MODULE_PREVIEWS} from './previews';
import type {SrsItem} from '../engine/srs.js';
import type {PaymentRequestRecord} from '../services/subscriptionService';

const PROMPT_STORAGE_KEY = 'lumo.paywall_prompt.v1';

export interface PaywallPromptState {
  lastShownDate: string | null;
}

export interface PaywallQuestionLike {
  id: string;
  field?: string;
  track?: string;
  term_en?: string;
  englishTerm?: string;
  status?: string;
}

export interface PaywallWording {
  headline: string;
  body: string;
  priceLine: string;
}

export interface PlanComparisonColumn {
  title: string;
  price: string;
  items: string[];
}

export interface FreeVsPlusComparison {
  free: PlanComparisonColumn;
  plus: PlanComparisonColumn;
}

export function getLocalDateIso(nowMs = Date.now()): string {
  const date = new Date(nowMs);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getPlanDailyPriceFcfa(
  plan: Pick<PlanConfig, 'priceFcfa' | 'durationDays'>,
): number {
  const safeDays = Math.max(1, plan.durationDays);
  return Math.max(1, Math.round(plan.priceFcfa / safeDays));
}

export function getLowestDailyPriceFcfa(
  plans: readonly PlanConfig[] = APP_CONFIG.plans,
): number {
  if (plans.length === 0) {
    return 0;
  }
  return Math.min(...plans.map((plan) => getPlanDailyPriceFcfa(plan)));
}

export function getWeeklyPriceLabel(
  plans: readonly PlanConfig[] = APP_CONFIG.plans,
): string {
  const weekly = plans.find((plan) => plan.id === 'hebdo') ?? plans[0];
  if (!weekly) {
    return '';
  }
  return `${formatFcfa(weekly.priceFcfa)} / ${weekly.label.toLowerCase()}`;
}

export function getPlanSavingsPercent(
  plan: Pick<PlanConfig, 'priceFcfa' | 'durationDays'>,
  plans: readonly PlanConfig[] = APP_CONFIG.plans,
): number {
  const baseline = plans.reduce<PlanConfig | null>((shortest, candidate) => {
    if (!shortest || candidate.durationDays < shortest.durationDays) {
      return candidate;
    }
    return shortest;
  }, null);

  if (!baseline || plan.durationDays <= baseline.durationDays) {
    return 0;
  }

  const baseDaily = baseline.priceFcfa / Math.max(1, baseline.durationDays);
  const planDaily = plan.priceFcfa / Math.max(1, plan.durationDays);
  if (baseDaily <= 0 || planDaily >= baseDaily) {
    return 0;
  }

  return Math.round((1 - planDaily / baseDaily) * 100);
}

export function getFieldPreviewTerms(
  trackOrFieldId: string | null | undefined,
  limit = 6,
): string[] {
  const normalized = normalizeContentFieldId(trackOrFieldId ?? 'informatique');
  const targetField =
    normalized === 'general' ? (APP_CONFIG.openTracks[0] ?? 'informatique') : normalized;
  const prefix = `${targetField}/`;
  const result: string[] = [];
  const seen = new Set<string>();

  for (const [key, preview] of Object.entries(MODULE_PREVIEWS)) {
    if (!key.startsWith(prefix)) continue;
    const candidate = preview.previewTerms[0] ?? preview.sample.term_en;
    const clean = candidate.trim();
    const lower = clean.toLowerCase();
    if (!clean || seen.has(lower)) continue;
    seen.add(lower);
    result.push(clean);
    if (result.length >= limit) break;
  }

  return result;
}

function getGeneralWordKeyFromId(questionId: string): string {
  const match = questionId.match(/^(en-\d+)(?:-|$)/i);
  if (match) {
    return match[1].toLowerCase();
  }
  return questionId.toLowerCase();
}

export function countLearnedGeneralWords(
  srsItems: Record<string, SrsItem>,
  questions?: ReadonlyArray<PaywallQuestionLike>,
): number {
  const learnedKeys = new Set<string>();
  const questionById = new Map<string, PaywallQuestionLike>();

  if (questions && questions.length > 0) {
    for (const q of questions) {
      if (q && typeof q.id === 'string') {
        questionById.set(q.id, q);
      }
    }
  }

  for (const [questionId, item] of Object.entries(srsItems)) {
    if (!item) continue;
    const isLearned = (item.correctCount ?? 0) > 0 || item.box >= 2;
    if (!isLearned) continue;

    const matchedQuestion = questionById.get(questionId);
    if (matchedQuestion) {
      const rawField = String(matchedQuestion.field ?? matchedQuestion.track ?? '');
      if (normalizeContentFieldId(rawField) !== 'general') {
        continue;
      }
      const termKey = String(
        matchedQuestion.term_en ?? matchedQuestion.englishTerm ?? '',
      )
        .trim()
        .toLowerCase();
      learnedKeys.add(termKey || getGeneralWordKeyFromId(questionId));
      continue;
    }

    if (questionId.startsWith('en-')) {
      learnedKeys.add(getGeneralWordKeyFromId(questionId));
    }
  }

  return learnedKeys.size;
}

export function getFieldWordsCount(
  trackOrFieldId: string | null | undefined,
  questions?: ReadonlyArray<PaywallQuestionLike>,
  devMode = false,
): number {
  const normalized = normalizeContentFieldId(trackOrFieldId ?? 'informatique');
  const targetField =
    normalized === 'general' ? (APP_CONFIG.openTracks[0] ?? 'informatique') : normalized;

  if (questions && questions.length > 0) {
    const uniqueTerms = new Set<string>();
    for (const q of questions) {
      if (!q) continue;
      if (!devMode && q.status && q.status !== 'validated') continue;
      const rawField = String(q.field ?? q.track ?? '');
      if (normalizeContentFieldId(rawField) !== targetField) continue;
      const term = String(q.term_en ?? q.englishTerm ?? '').trim().toLowerCase();
      if (term) {
        uniqueTerms.add(term);
      }
    }
    if (uniqueTerms.size > 0) {
      return uniqueTerms.size;
    }
  }

  let totalFromPreviews = 0;
  const prefix = `${targetField}/`;
  for (const [key, preview] of Object.entries(MODULE_PREVIEWS)) {
    if (key.startsWith(prefix)) {
      totalFromPreviews += preview.wordCount;
    }
  }
  return totalFromPreviews;
}

export function buildPaywallWording(input: {
  generalWordsLearned: number;
  fieldWordsAvailable: number;
  dailyPriceFcfa: number;
  trackId?: string | null;
  trialEnded?: boolean;
}): PaywallWording {
  const safeLearned = Math.max(0, Math.floor(input.generalWordsLearned));
  const safeFieldWords = Math.max(0, Math.floor(input.fieldWordsAvailable));
  const normalized = normalizeContentFieldId(input.trackId ?? 'informatique');
  const generalUnit = safeLearned > 1 ? 'mots' : 'mot';
  const fieldTargetLabel =
    normalized === 'general'
      ? 'de la filière Informatique'
      : 'de ta filière';

  return {
    headline: input.trialEnded
      ? 'Ton accès Lumo Plus est terminé'
      : 'Passe à Lumo Plus',
    body: `Tu as appris ${safeLearned} ${generalUnit} d’anglais général. ${safeFieldWords} mots ${fieldTargetLabel} t’attendent.`,
    priceLine: `Dès ${formatFcfa(input.dailyPriceFcfa)} / jour avec Lumo Plus.`,
  };
}

export function getFreeVsPlusComparison(input: {
  fieldWordsAvailable: number;
  dailyPriceFcfa: number;
}): FreeVsPlusComparison {
  const {generalModulesCount, generalWordsPerModule} = APP_CONFIG.freeLimits;
  return {
    free: {
      title: 'Gratuit',
      price: formatFcfa(0),
      items: [
        `${generalModulesCount} modules d’anglais général (${generalWordsPerModule} mots chacun)`,
        'Sans limite quotidienne',
        'Aperçu (1 mot offert) par module de filière',
      ],
    },
    plus: {
      title: 'Lumo Plus',
      price: `Dès ${formatFcfa(input.dailyPriceFcfa)} / jour`,
      items: [
        `Tous les modules de ta filière (${input.fieldWordsAvailable} mots)`,
        'Tous les exercices (QCM, traduction, phrases)',
        'Révision ciblée (« Tes points faibles »)',
      ],
    },
  };
}

export function getPendingPayment(
  payments: ReadonlyArray<PaymentRequestRecord>,
): PaymentRequestRecord | null {
  return payments.find((p) => p.status === 'en_attente') ?? null;
}

export function shouldShowLessonResultPaywall(input: {
  plusActive: boolean;
  hasPendingPayment: boolean;
  lastShownDate: string | null;
  todayIso: string;
}): boolean {
  if (input.plusActive || input.hasPendingPayment) {
    return false;
  }
  return input.lastShownDate !== input.todayIso;
}

export function readPaywallPromptState(): PaywallPromptState {
  if (typeof window === 'undefined') {
    return {lastShownDate: null};
  }
  try {
    const raw = window.localStorage.getItem(PROMPT_STORAGE_KEY);
    if (!raw) {
      return {lastShownDate: null};
    }
    const parsed = JSON.parse(raw) as Partial<PaywallPromptState>;
    return {
      lastShownDate:
        typeof parsed?.lastShownDate === 'string' ? parsed.lastShownDate : null,
    };
  } catch {
    return {lastShownDate: null};
  }
}

export function canShowLessonResultPaywall(input: {
  plusActive: boolean;
  hasPendingPayment: boolean;
  nowMs?: number;
}): boolean {
  const {lastShownDate} = readPaywallPromptState();
  const todayIso = getLocalDateIso(input.nowMs);
  return shouldShowLessonResultPaywall({
    plusActive: input.plusActive,
    hasPendingPayment: input.hasPendingPayment,
    lastShownDate,
    todayIso,
  });
}

export function markLessonResultPaywallShown(nowMs = Date.now()): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const next: PaywallPromptState = {
      lastShownDate: getLocalDateIso(nowMs),
    };
    window.localStorage.setItem(PROMPT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota / privacy mode errors cleanly
  }
}
