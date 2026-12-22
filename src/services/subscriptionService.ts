import {APP_CONFIG, type PlanConfig} from '../config/appConfig';
import {isSupabaseConfigured, supabase} from '../lib/supabase';
import {mapAuthErrorFr} from './authService';

const SUB_CACHE_KEY = 'lumo.sub_cache.v1';
const DAY_MS = 24 * 60 * 60 * 1000;

export type SubscriptionStatus = 'gratuit' | 'actif' | 'expiré';

export interface SubscriptionSnapshot {
  plan: string;
  status: SubscriptionStatus;
  expiresAt: string | null;
  isActive: boolean;
  verifiedAt: number | null;
  fromGraceCache: boolean;
}

export interface PaymentRequestRecord {
  id: string;
  plan: string;
  montant: number;
  operateur: string;
  telephone_payeur: string;
  reference_transaction: string;
  provider: 'manuel' | 'kkiapay' | 'fedapay';
  status: 'en_attente' | 'confirmé' | 'rejeté';
  created_at: string;
  confirmed_at: string | null;
  rejection_reason?: string | null;
  motif_rejet?: string | null;
  reason?: string | null;
}

interface CachedSubscription {
  userId: string;
  plan: string;
  status: SubscriptionStatus;
  expiresAt: string | null;
  verifiedAt: number;
}

export const FREE_SUBSCRIPTION: SubscriptionSnapshot = {
  plan: 'gratuit',
  status: 'gratuit',
  expiresAt: null,
  isActive: false,
  verifiedAt: null,
  fromGraceCache: false,
};

function evaluateIsActive(
  status: SubscriptionStatus,
  expiresAt: string | null,
  nowMs = Date.now(),
): boolean {
  if (status !== 'actif') {
    return false;
  }
  if (!expiresAt) {
    return true;
  }
  const expiresMs = Date.parse(expiresAt);
  if (!Number.isFinite(expiresMs)) {
    return false;
  }
  return expiresMs > nowMs;
}

function readCachedSubscription(userId: string): SubscriptionSnapshot | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(SUB_CACHE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<CachedSubscription>;
    if (!parsed || parsed.userId !== userId || typeof parsed.verifiedAt !== 'number') {
      return null;
    }
    const nowMs = Date.now();
    const graceMs = APP_CONFIG.offline.subscriptionGraceDays * DAY_MS;
    if (nowMs - parsed.verifiedAt > graceMs || parsed.verifiedAt > nowMs + DAY_MS) {
      return null;
    }
    const status: SubscriptionStatus =
      parsed.status === 'actif' || parsed.status === 'expiré' ? parsed.status : 'gratuit';
    const expiresAt = typeof parsed.expiresAt === 'string' ? parsed.expiresAt : null;
    const isActive = evaluateIsActive(status, expiresAt, nowMs);

    return {
      plan: typeof parsed.plan === 'string' ? parsed.plan : 'gratuit',
      status: isActive ? 'actif' : status === 'actif' ? 'expiré' : status,
      expiresAt,
      isActive,
      verifiedAt: parsed.verifiedAt,
      fromGraceCache: true,
    };
  } catch {
    return null;
  }
}

function writeCachedSubscription(userId: string, snapshot: SubscriptionSnapshot): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const cache: CachedSubscription = {
      userId,
      plan: snapshot.plan,
      status: snapshot.status,
      expiresAt: snapshot.expiresAt,
      verifiedAt: snapshot.verifiedAt ?? Date.now(),
    };
    window.localStorage.setItem(SUB_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearSubscriptionCache(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.removeItem(SUB_CACHE_KEY);
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export async function fetchServerSubscription(userId: string): Promise<{
  ok: boolean;
  snapshot: SubscriptionSnapshot;
  error?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      snapshot: readCachedSubscription(userId) ?? FREE_SUBSCRIPTION,
      error: 'Serveur Supabase non configuré.',
    };
  }

  try {
    const {data, error} = await supabase
      .from('subscriptions')
      .select('plan, status, expires_at, updated_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        snapshot: readCachedSubscription(userId) ?? FREE_SUBSCRIPTION,
        error: mapAuthErrorFr(error),
      };
    }

    const row = data as {
      plan?: string;
      status?: string;
      expires_at?: string | null;
    } | null;

    const nowMs = Date.now();
    const status: SubscriptionStatus =
      row?.status === 'actif' || row?.status === 'expiré' ? row.status : 'gratuit';
    const expiresAt = typeof row?.expires_at === 'string' ? row.expires_at : null;
    const isActive = evaluateIsActive(status, expiresAt, nowMs);

    const snapshot: SubscriptionSnapshot = {
      plan: row?.plan || 'gratuit',
      status: isActive ? 'actif' : status === 'actif' ? 'expiré' : status,
      expiresAt,
      isActive,
      verifiedAt: nowMs,
      fromGraceCache: false,
    };

    writeCachedSubscription(userId, snapshot);
    return {ok: true, snapshot};
  } catch (err) {
    return {
      ok: false,
      snapshot: readCachedSubscription(userId) ?? FREE_SUBSCRIPTION,
      error: mapAuthErrorFr(err),
    };
  }
}

export async function fetchMyPayments(userId: string): Promise<{
  ok: boolean;
  payments: PaymentRequestRecord[];
  error?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {ok: false, payments: [], error: 'Serveur Supabase non configuré.'};
  }

  try {
    const {data, error} = await supabase
      .from('payments')
      .select(
        'id, plan, montant, operateur, telephone_payeur, reference_transaction, provider, status, created_at, confirmed_at',
      )
      .eq('user_id', userId)
      .order('created_at', {ascending: false})
      .limit(10);

    if (error) {
      return {ok: false, payments: [], error: mapAuthErrorFr(error)};
    }

    return {
      ok: true,
      payments: (data as PaymentRequestRecord[] | null) ?? [],
    };
  } catch (err) {
    return {ok: false, payments: [], error: mapAuthErrorFr(err)};
  }
}

export async function submitManualPaymentRequest(input: {
  userId: string;
  planId: PlanConfig['id'];
  operateur: string;
  telephonePayeur: string;
  referenceTransaction: string;
}): Promise<{
  ok: boolean;
  payment?: PaymentRequestRecord;
  error?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      error: 'Serveur Supabase non configuré. Impossible d’envoyer la demande.',
    };
  }

  const plan = APP_CONFIG.plans.find((p) => p.id === input.planId);
  if (!plan) {
    return {ok: false, error: 'Offre invalide.'};
  }

  const operateur = input.operateur.trim();
  const telephonePayeur = input.telephonePayeur.trim();
  const referenceTransaction = input.referenceTransaction.trim();

  if (operateur.length < 2 || operateur.length > 40) {
    return {ok: false, error: 'Choisis un opérateur Mobile Money.'};
  }
  if (telephonePayeur.length < 6 || telephonePayeur.length > 25) {
    return {
      ok: false,
      error: 'Saisis le numéro de téléphone qui a effectué le transfert.',
    };
  }
  if (referenceTransaction.length < 4 || referenceTransaction.length > 80) {
    return {
      ok: false,
      error: 'Saisis la référence ou l’ID de transaction (au moins 4 caractères).',
    };
  }

  try {
    const {data, error} = await supabase
      .from('payments')
      .insert({
        user_id: input.userId,
        plan: plan.id,
        montant: plan.priceFcfa,
        operateur,
        telephone_payeur: telephonePayeur,
        reference_transaction: referenceTransaction,
        provider: 'manuel',
        status: 'en_attente',
      })
      .select(
        'id, plan, montant, operateur, telephone_payeur, reference_transaction, provider, status, created_at, confirmed_at',
      )
      .single();

    if (error) {
      if (error.code === '23505') {
        return {
          ok: false,
          error: 'Cette référence de transaction a déjà été envoyée.',
        };
      }
      return {ok: false, error: mapAuthErrorFr(error)};
    }

    return {ok: true, payment: data as PaymentRequestRecord};
  } catch (err) {
    return {ok: false, error: mapAuthErrorFr(err)};
  }
}

function mapTrialErrorReasonFr(reason: string): string {
  switch (reason) {
    case 'not_authenticated':
      return 'Connecte-toi d’abord à ton compte pour démarrer l’essai gratuit.';
    case 'no_device_registered':
      return 'Appareil non enregistré. Vérifie ta connexion internet puis réessaie.';
    case 'trial_already_used':
      return 'Tu as déjà utilisé ton essai gratuit Lumo Plus sur ce compte.';
    case 'device_already_used':
      return 'Cet appareil a déjà bénéficié d’un essai gratuit Lumo Plus.';
    case 'subscription_exists':
    case 'payment_confirmed':
      return 'L’essai gratuit est réservé aux comptes n’ayant jamais été abonnés.';
    default:
      return 'Impossible de démarrer l’essai gratuit pour le moment.';
  }
}

export async function startPlusTrial(userId: string): Promise<{
  ok: boolean;
  snapshot?: SubscriptionSnapshot;
  trialDays?: number;
  error?: string;
  reason?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      reason: 'not_configured',
      error: 'Connexion internet et compte requis pour démarrer l’essai gratuit.',
    };
  }

  try {
    const {data, error} = await supabase.rpc('start_plus_trial');
    if (error) {
      return {
        ok: false,
        reason: error.code,
        error: mapAuthErrorFr(error),
      };
    }

    const res = (data ?? {}) as {
      ok?: boolean;
      reason?: string;
      plan?: string;
      status?: string;
      trial_days?: number;
      expires_at?: string | null;
    };

    if (!res.ok) {
      const reason = String(res.reason ?? 'unknown');
      return {
        ok: false,
        reason,
        error: mapTrialErrorReasonFr(reason),
      };
    }

    const nowMs = Date.now();
    const expiresAt = typeof res.expires_at === 'string' ? res.expires_at : null;
    const snapshot: SubscriptionSnapshot = {
      plan: res.plan || 'essai',
      status: 'actif',
      expiresAt,
      isActive: evaluateIsActive('actif', expiresAt, nowMs),
      verifiedAt: nowMs,
      fromGraceCache: false,
    };

    writeCachedSubscription(userId, snapshot);
    return {
      ok: true,
      snapshot,
      trialDays:
        typeof res.trial_days === 'number' && Number.isFinite(res.trial_days)
          ? res.trial_days
          : 3,
    };
  } catch (err) {
    return {
      ok: false,
      reason: 'network_error',
      error: mapAuthErrorFr(err),
    };
  }
}

export function getPlanLabel(planId: string): string {
  if (planId === 'essai') {
    return 'Essai gratuit';
  }
  const match = APP_CONFIG.plans.find((p) => p.id === planId);
  return match ? match.label : planId === 'gratuit' ? 'Gratuit' : planId;
}

export function formatDateFr(iso: string | null): string {
  if (!iso) {
    return '';
  }
  try {
    return new Date(iso).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}
