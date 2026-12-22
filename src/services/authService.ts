import type {AuthError, Session, User} from '@supabase/supabase-js';
import {isSupabaseConfigured, supabase} from '../lib/supabase';

const DEVICE_ID_KEY = 'lumo.device_id.v1';

export interface AuthResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
  inIframe?: boolean;
}

function generateUuidFallback(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Identifiant unique de l'appareil utilisé pour appliquer la limite
 * de 2 appareils par compte côté serveur (table `devices`).
 */
export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') {
    return 'server-device-id';
  }
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.trim().length >= 6) {
      return existing.trim();
    }
    const created = `web-${generateUuidFallback()}`;
    window.localStorage.setItem(DEVICE_ID_KEY, created);
    return created;
  } catch {
    return `tmp-${generateUuidFallback()}`;
  }
}

export function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') {
    return 'Appareil inconnu';
  }
  const ua = navigator.userAgent || '';
  const platform = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/i.test(ua)
      ? 'iPhone / iPad'
      : /Windows/i.test(ua)
        ? 'Windows'
        : /Mac/i.test(ua)
          ? 'Mac'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Web';
  const browser = /Edg/i.test(ua)
    ? 'Edge'
    : /Chrome|CriOS/i.test(ua)
      ? 'Chrome'
      : /Firefox|FxiOS/i.test(ua)
        ? 'Firefox'
        : /Safari/i.test(ua)
          ? 'Safari'
          : 'Navigateur';
  return `${browser} · ${platform}`;
}

export function mapAuthErrorFr(error: AuthError | Error | unknown): string {
  if (!error) {
    return 'Une erreur est survenue. Réessaie dans un instant.';
  }
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as {message?: unknown}).message ?? '')
        : String(error);
  const msg = raw.toLowerCase();

  if (msg.includes('failed to fetch') || msg.includes('network') || msg.includes('offline')) {
    return 'Connexion internet requise. Vérifie ton réseau et réessaie.';
  }
  if (msg.includes('invalid login credentials')) {
    return 'E-mail ou mot de passe incorrect.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Confirme d’abord ton adresse e-mail depuis ta boîte de réception.';
  }
  if (msg.includes('user already registered') || msg.includes('already been registered')) {
    return 'Un compte existe déjà avec cet e-mail. Connecte-toi.';
  }
  if (msg.includes('password should be at least') || msg.includes('weak password')) {
    return 'Le mot de passe doit contenir au moins 6 caractères.';
  }
  if (msg.includes('rate limit') || msg.includes('too many requests')) {
    return 'Trop de tentatives. Attends quelques minutes avant de réessayer.';
  }
  if (msg.includes('invalid email') || msg.includes('unable to validate email')) {
    return 'Saisis une adresse e-mail valide.';
  }
  if (
    msg.includes('unsupported provider') ||
    msg.includes('provider is not enabled')
  ) {
    return 'La connexion Google n’est pas encore activée dans Supabase (Authentication → Providers → Google).';
  }
  if (msg.includes('redirect_uri_mismatch')) {
    return 'L’adresse de redirection Google ne correspond pas. Vérifie la configuration dans Google Cloud et Supabase.';
  }
  if (msg.includes('access_denied')) {
    return 'Connexion Google annulée.';
  }
  return raw || 'Impossible de contacter le serveur.';
}

export function consumeOAuthErrorFromUrl(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const searchParams = new URLSearchParams(window.location.search);
    const hashRaw = window.location.hash.replace(/^#/, '');
    const hashParams = hashRaw.includes('=')
      ? new URLSearchParams(hashRaw)
      : new URLSearchParams();

    const errCode = searchParams.get('error') ?? hashParams.get('error');
    const errDesc =
      searchParams.get('error_description') ?? hashParams.get('error_description');

    if (!errCode && !errDesc) {
      return null;
    }

    searchParams.delete('error');
    searchParams.delete('error_code');
    searchParams.delete('error_description');
    const remainingSearch = searchParams.toString();
    const cleanUrl = `${window.location.pathname}${remainingSearch ? `?${remainingSearch}` : ''}#/`;
    window.history.replaceState(null, '', cleanUrl);

    return mapAuthErrorFr(errDesc || errCode || 'Connexion Google annulée.');
  } catch {
    return null;
  }
}

export function isRunningInIframe(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isValidEmail(value: string): boolean {
  const trimmed = value.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) && trimmed.length <= 254;
}

export async function getCurrentSession(): Promise<Session | null> {
  if (!supabase) {
    return null;
  }
  try {
    const {data, error} = await supabase.auth.getSession();
    if (error) {
      return null;
    }
    return data.session;
  } catch {
    return null;
  }
}

export async function signUpWithEmail(params: {
  email: string;
  password: string;
  prenom: string;
}): Promise<AuthResult<{user: User | null; needsEmailConfirmation: boolean}>> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      error: 'Serveur Supabase non configuré. Vérifie le fichier .env.',
    };
  }
  const email = params.email.trim().toLowerCase();
  const prenom = params.prenom.trim().slice(0, 80);

  if (!isValidEmail(email)) {
    return {ok: false, error: 'Saisis une adresse e-mail valide.'};
  }
  if (params.password.length < 6) {
    return {
      ok: false,
      error: 'Le mot de passe doit contenir au moins 6 caractères.',
    };
  }

  try {
    const {data, error} = await supabase.auth.signUp({
      email,
      password: params.password,
      options: {
        data: {prenom},
      },
    });
    if (error) {
      return {ok: false, error: mapAuthErrorFr(error)};
    }
    return {
      ok: true,
      data: {
        user: data.user,
        needsEmailConfirmation: !data.session,
      },
    };
  } catch (err) {
    return {ok: false, error: mapAuthErrorFr(err)};
  }
}

export async function signInWithEmail(params: {
  email: string;
  password: string;
}): Promise<AuthResult<{user: User | null}>> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      error: 'Serveur Supabase non configuré. Vérifie le fichier .env.',
    };
  }
  const email = params.email.trim().toLowerCase();
  if (!isValidEmail(email)) {
    return {ok: false, error: 'Saisis une adresse e-mail valide.'};
  }
  if (!params.password) {
    return {ok: false, error: 'Saisis ton mot de passe.'};
  }

  try {
    const {data, error} = await supabase.auth.signInWithPassword({
      email,
      password: params.password,
    });
    if (error) {
      return {ok: false, error: mapAuthErrorFr(error)};
    }
    return {ok: true, data: {user: data.user}};
  } catch (err) {
    return {ok: false, error: mapAuthErrorFr(err)};
  }
}

export async function signInWithGoogle(): Promise<AuthResult> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      error: 'Serveur Supabase non configuré. Vérifie le fichier .env.',
    };
  }
  if (isRunningInIframe()) {
    return {
      ok: false,
      inIframe: true,
      error:
        'Google bloque la connexion dans cet aperçu intégré. Ouvre Lumo dans un nouvel onglet pour te connecter avec Google.',
    };
  }
  try {
    const redirectTo = `${window.location.origin}${window.location.pathname}`;
    const {error} = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        queryParams: {
          prompt: 'select_account',
        },
      },
    });
    if (error) {
      return {ok: false, error: mapAuthErrorFr(error)};
    }
    return {ok: true};
  } catch (err) {
    return {ok: false, error: mapAuthErrorFr(err)};
  }
}

export async function requestPasswordReset(emailInput: string): Promise<AuthResult> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      error: 'Serveur Supabase non configuré. Vérifie le fichier .env.',
    };
  }
  const email = emailInput.trim().toLowerCase();
  if (!isValidEmail(email)) {
    return {ok: false, error: 'Saisis une adresse e-mail valide.'};
  }
  try {
    const redirectTo = `${window.location.origin}${window.location.pathname}`;
    const {error} = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo,
    });
    if (error) {
      return {ok: false, error: mapAuthErrorFr(error)};
    }
    return {ok: true};
  } catch (err) {
    return {ok: false, error: mapAuthErrorFr(err)};
  }
}

export async function signOutAccount(): Promise<AuthResult> {
  if (!supabase) {
    return {ok: true};
  }
  try {
    const {error} = await supabase.auth.signOut();
    if (error) {
      return {ok: false, error: mapAuthErrorFr(error)};
    }
    return {ok: true};
  } catch (err) {
    return {ok: false, error: mapAuthErrorFr(err)};
  }
}
