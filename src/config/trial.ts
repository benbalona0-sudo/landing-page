import type {HistoryEntry} from '../data/srsStore';
import type {PaywallQuestionLike} from './paywall';
import type {SubscriptionSnapshot} from '../services/subscriptionService';

export const TRIAL_PLAN_ID = 'essai' as const;
export const TRIAL_DAYS_DEFAULT = 3;
export const TRIAL_MIN_LESSONS_BEFORE_OFFER = 2;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const TRIAL_STORAGE_KEY = 'lumo.trial.v1';

export interface TrialLocalMeta {
  pendingAfterAuth: boolean;
  startedAtMs: number | null;
  expiresAtIso: string | null;
  trialDays: number;
}

export interface TrialCountdown {
  active: boolean;
  expired: boolean;
  remainingMs: number;
  daysLeft: number;
  hoursLeft: number;
  isLastDay: boolean;
  label: string;
}

export function isActiveTrial(subscription: SubscriptionSnapshot): boolean {
  return (
    subscription.isActive &&
    subscription.plan === TRIAL_PLAN_ID &&
    Boolean(subscription.expiresAt)
  );
}

export function isTrialEnded(subscription: SubscriptionSnapshot): boolean {
  return (
    !subscription.isActive &&
    subscription.plan === TRIAL_PLAN_ID &&
    subscription.status === 'expiré'
  );
}

export function isTrialEligible(input: {
  lessonsDone: number;
  subscription: SubscriptionSnapshot;
  hasConfirmedPayment: boolean;
  hasPendingPayment: boolean;
}): boolean {
  if (input.lessonsDone < TRIAL_MIN_LESSONS_BEFORE_OFFER) {
    return false;
  }
  if (input.hasConfirmedPayment || input.hasPendingPayment) {
    return false;
  }
  const sub = input.subscription;
  if (sub.isActive) {
    return false;
  }
  if (sub.plan === TRIAL_PLAN_ID) {
    return false;
  }
  if (sub.status === 'actif' || sub.status === 'expiré') {
    return false;
  }
  if (sub.expiresAt !== null) {
    return false;
  }
  return true;
}

export function getTrialCountdown(
  expiresAtIso: string | null,
  nowMs = Date.now(),
): TrialCountdown {
  if (!expiresAtIso) {
    return {
      active: false,
      expired: false,
      remainingMs: 0,
      daysLeft: 0,
      hoursLeft: 0,
      isLastDay: false,
      label: '',
    };
  }

  const expiresMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(expiresMs)) {
    return {
      active: false,
      expired: false,
      remainingMs: 0,
      daysLeft: 0,
      hoursLeft: 0,
      isLastDay: false,
      label: '',
    };
  }

  const remainingMs = expiresMs - nowMs;
  if (remainingMs <= 0) {
    return {
      active: false,
      expired: true,
      remainingMs: 0,
      daysLeft: 0,
      hoursLeft: 0,
      isLastDay: false,
      label: 'Ton essai gratuit est terminé',
    };
  }

  const hoursLeft = Math.max(1, Math.ceil(remainingMs / HOUR_MS));
  const daysLeft = Math.max(1, Math.ceil(remainingMs / DAY_MS));
  const isLastDay = remainingMs <= DAY_MS;

  let label: string;
  if (isLastDay) {
    label =
      hoursLeft === 1
        ? 'Dernier jour d’essai (1 h restante)'
        : `Dernier jour d’essai (${hoursLeft} h restantes)`;
  } else {
    const unit = daysLeft > 1 ? 'jours' : 'jour';
    label = `Il te reste ${daysLeft} ${unit} d’essai`;
  }

  return {
    active: true,
    expired: false,
    remainingMs,
    daysLeft,
    hoursLeft,
    isLastDay,
    label,
  };
}

function getWordKeyFromId(questionId: string): string {
  const prefixed = questionId.match(/^((?:en|info)-\d+)(?:-|$)/i);
  if (prefixed) {
    return prefixed[1].toLowerCase();
  }
  return questionId
    .replace(/-(en2fr|fr2en|sentence|typed|order|vf|qcm|listen|complete)$/i, '')
    .toLowerCase();
}

export function getTrialWindowMs(input: {
  expiresAtIso: string | null;
  startedAtMs?: number | null;
  trialDays?: number;
}): {startMs: number; endMs: number} | null {
  if (!input.expiresAtIso) {
    return null;
  }
  const endMs = Date.parse(input.expiresAtIso);
  if (!Number.isFinite(endMs)) {
    return null;
  }
  const safeDays = Math.max(1, input.trialDays ?? TRIAL_DAYS_DEFAULT);
  const startMs =
    typeof input.startedAtMs === 'number' &&
    Number.isFinite(input.startedAtMs) &&
    input.startedAtMs < endMs
      ? input.startedAtMs
      : endMs - safeDays * DAY_MS;
  return {startMs, endMs};
}

export function countWordsSeenDuringTrial(
  history: ReadonlyArray<HistoryEntry>,
  windowMs: {startMs: number; endMs: number} | null,
  questions?: ReadonlyArray<PaywallQuestionLike>,
): number {
  if (!windowMs || history.length === 0) {
    return 0;
  }

  const questionById = new Map<string, PaywallQuestionLike>();
  if (questions && questions.length > 0) {
    for (const q of questions) {
      if (q && typeof q.id === 'string') {
        questionById.set(q.id, q);
      }
    }
  }

  const seenKeys = new Set<string>();
  for (const entry of history) {
    if (!entry || typeof entry.questionId !== 'string') continue;
    if (entry.answeredAt < windowMs.startMs || entry.answeredAt > windowMs.endMs) {
      continue;
    }
    const matched = questionById.get(entry.questionId);
    if (matched) {
      const term = String(matched.term_en ?? matched.englishTerm ?? '')
        .trim()
        .toLowerCase();
      seenKeys.add(term || getWordKeyFromId(entry.questionId));
    } else {
      seenKeys.add(getWordKeyFromId(entry.questionId));
    }
  }

  return seenKeys.size;
}

const DEFAULT_TRIAL_META: TrialLocalMeta = {
  pendingAfterAuth: false,
  startedAtMs: null,
  expiresAtIso: null,
  trialDays: TRIAL_DAYS_DEFAULT,
};

export function readTrialMeta(): TrialLocalMeta {
  if (typeof window === 'undefined') {
    return DEFAULT_TRIAL_META;
  }
  try {
    const raw = window.localStorage.getItem(TRIAL_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_TRIAL_META;
    }
    const parsed = JSON.parse(raw) as Partial<TrialLocalMeta>;
    return {
      pendingAfterAuth: Boolean(parsed?.pendingAfterAuth),
      startedAtMs:
        typeof parsed?.startedAtMs === 'number' && Number.isFinite(parsed.startedAtMs)
          ? parsed.startedAtMs
          : null,
      expiresAtIso: typeof parsed?.expiresAtIso === 'string' ? parsed.expiresAtIso : null,
      trialDays:
        typeof parsed?.trialDays === 'number' &&
        Number.isFinite(parsed.trialDays) &&
        parsed.trialDays >= 1
          ? Math.floor(parsed.trialDays)
          : TRIAL_DAYS_DEFAULT,
    };
  } catch {
    return DEFAULT_TRIAL_META;
  }
}

function writeTrialMeta(next: TrialLocalMeta): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(TRIAL_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota / privacy errors cleanly
  }
}

export function setPendingTrialAfterAuth(pending: boolean): void {
  const current = readTrialMeta();
  writeTrialMeta({...current, pendingAfterAuth: pending});
}

export function saveTrialWindow(
  expiresAtIso: string,
  trialDays = TRIAL_DAYS_DEFAULT,
  startedAtMs = Date.now(),
): void {
  const current = readTrialMeta();
  writeTrialMeta({
    ...current,
    pendingAfterAuth: false,
    startedAtMs,
    expiresAtIso,
    trialDays: Math.max(1, Math.floor(trialDays)),
  });
}

export function clearTrialMeta(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.removeItem(TRIAL_STORAGE_KEY);
  } catch {
    // Ignore storage errors cleanly
  }
}

export function buildTrialRecapLine(wordsSeen: number, trialDays = TRIAL_DAYS_DEFAULT): string {
  const safeCount = Math.max(0, Math.floor(wordsSeen));
  const safeDays = Math.max(1, Math.floor(trialDays));
  const wordUnit = safeCount > 1 ? 'mots vus' : 'mot vu';
  const dayUnit = safeDays > 1 ? 'jours' : 'jour';
  return `Bilan de ton essai : ${safeCount} ${wordUnit} pendant tes ${safeDays} ${dayUnit}.`;
}
