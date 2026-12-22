import {
  findNewConfirmedPaymentIds,
  isValidFunnelEvent,
  type FunnelEvent,
} from '../config/funnel';
import {isSupabaseConfigured, supabase} from '../lib/supabase';

const CONFIRMED_TRACKED_STORAGE_KEY = 'lumo.funnel_confirmed.v1';

/**
 * Envoie un compteur anonyme via RPC `track_event(p_event)`.
 * Aucun user_id, aucun device_id, aucune donnée personnelle.
 * N'attend jamais de réponse et ignore silencieusement toute erreur réseau ou serveur.
 */
export function trackEvent(event: FunnelEvent): void {
  if (!isValidFunnelEvent(event)) {
    return;
  }
  if (!isSupabaseConfigured || !supabase) {
    return;
  }
  try {
    void Promise.resolve(supabase.rpc('track_event', {p_event: event})).then(
      () => undefined,
      () => undefined,
    );
  } catch {
    // Silent failure: analytics must never block or break the UI.
  }
}

function readTrackedConfirmedPaymentIds(): string[] {
  if (typeof window === 'undefined') {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(CONFIRMED_TRACKED_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

function saveTrackedConfirmedPaymentIds(ids: string[]): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    // Keep only the most recent 50 local markers to avoid unbounded storage growth.
    window.localStorage.setItem(
      CONFIRMED_TRACKED_STORAGE_KEY,
      JSON.stringify(ids.slice(-50)),
    );
  } catch {
    // Ignore storage errors cleanly.
  }
}

/**
 * Émet `payment_confirmed` une seule fois par paiement confirmé observé localement.
 * Seul le nom de l'événement est envoyé au serveur (aucun ID de paiement).
 */
export function trackConfirmedPayments(
  payments: ReadonlyArray<{id: string; status: string}>,
): void {
  const alreadyTracked = readTrackedConfirmedPaymentIds();
  const newlyConfirmed = findNewConfirmedPaymentIds(payments, alreadyTracked);
  if (newlyConfirmed.length === 0) {
    return;
  }
  saveTrackedConfirmedPaymentIds([...alreadyTracked, ...newlyConfirmed]);
  for (let i = 0; i < newlyConfirmed.length; i += 1) {
    trackEvent('payment_confirmed');
  }
}
