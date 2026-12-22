import type {FiliereId} from '../config/appConfig';
import type {DailyGoal, LevelId, TrackId} from '../data/profileStore';
import {isSupabaseConfigured, supabase} from '../lib/supabase';
import {
  getDeviceLabel,
  getOrCreateDeviceId,
  isValidEmail,
  mapAuthErrorFr,
  type AuthResult,
} from './authService';

export interface RemoteProfile {
  id: string;
  prenom: string;
  filiere: FiliereId;
  niveau: LevelId;
  objectif_minutes: 5 | 10 | 15;
  updated_at?: string;
}

export interface RegisteredDevice {
  user_id: string;
  device_id: string;
  label: string | null;
  derniere_connexion: string;
}

export interface DeviceRegistrationResult {
  ok: boolean;
  reason?: 'limit_reached' | 'not_authenticated' | 'invalid_device_id' | 'network_error';
  activeCount?: number;
  maxDevices?: number;
  alreadyRegistered?: boolean;
  error?: string;
}

export function dailyGoalToMinutes(goal: DailyGoal): 5 | 10 | 15 {
  if (goal === 1) {
    return 5;
  }
  if (goal === 3) {
    return 15;
  }
  return 10;
}

export function minutesToDailyGoal(minutes: number): DailyGoal {
  if (minutes <= 5) {
    return 1;
  }
  if (minutes >= 15) {
    return 3;
  }
  return 2;
}

/**
 * La table `profiles` n'accepte que les 3 filières principales
 * ('informatique', 'sante', 'finance'). Le module transversal
 * 'anglais-general' est conservé localement pour les quiz.
 */
export function mapTrackToFiliere(track: TrackId | null): FiliereId {
  if (track === 'informatique') {
    return 'informatique';
  }
  return 'informatique';
}

export async function fetchRemoteProfile(
  userId: string,
): Promise<AuthResult<RemoteProfile | null>> {
  if (!supabase) {
    return {ok: false, error: 'Serveur Supabase non configuré.'};
  }
  try {
    const {data, error} = await supabase
      .from('profiles')
      .select('id, prenom, filiere, niveau, objectif_minutes, updated_at')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      return {ok: false, error: mapAuthErrorFr(error)};
    }
    return {ok: true, data: (data as RemoteProfile | null) ?? null};
  } catch (err) {
    return {ok: false, error: mapAuthErrorFr(err)};
  }
}

export async function saveRemoteProfile(
  userId: string,
  patch: {
    prenom?: string;
    filiere?: FiliereId;
    niveau?: LevelId;
    objectif_minutes?: 5 | 10 | 15;
  },
): Promise<AuthResult<RemoteProfile>> {
  if (!supabase) {
    return {ok: false, error: 'Serveur Supabase non configuré.'};
  }

  const payload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (patch.prenom !== undefined) {
    payload.prenom = patch.prenom.trim().slice(0, 80);
  }
  if (patch.filiere !== undefined) {
    payload.filiere = patch.filiere;
  }
  if (patch.niveau !== undefined) {
    payload.niveau = patch.niveau;
  }
  if (patch.objectif_minutes !== undefined) {
    payload.objectif_minutes = patch.objectif_minutes;
  }

  try {
    const {data, error} = await supabase
      .from('profiles')
      .update(payload)
      .eq('id', userId)
      .select('id, prenom, filiere, niveau, objectif_minutes, updated_at')
      .single();

    if (error) {
      return {ok: false, error: mapAuthErrorFr(error)};
    }
    return {ok: true, data: data as RemoteProfile};
  } catch (err) {
    return {ok: false, error: mapAuthErrorFr(err)};
  }
}

export async function registerCurrentDevice(): Promise<DeviceRegistrationResult> {
  if (!supabase) {
    return {ok: false, reason: 'network_error', error: 'Serveur Supabase non configuré.'};
  }
  const deviceId = getOrCreateDeviceId();
  const label = getDeviceLabel();

  try {
    const {data, error} = await supabase.rpc('register_device', {
      p_device_id: deviceId,
      p_label: label,
    });
    if (error) {
      return {ok: false, reason: 'network_error', error: mapAuthErrorFr(error)};
    }
    const result = (data ?? {}) as {
      ok?: boolean;
      reason?: string;
      active_count?: number;
      max_devices?: number;
      already_registered?: boolean;
    };
    if (result.ok) {
      return {
        ok: true,
        alreadyRegistered: Boolean(result.already_registered),
        activeCount: result.active_count,
        maxDevices: result.max_devices,
      };
    }
    return {
      ok: false,
      reason:
        result.reason === 'limit_reached' ||
        result.reason === 'not_authenticated' ||
        result.reason === 'invalid_device_id'
          ? result.reason
          : 'network_error',
      activeCount: result.active_count,
      maxDevices: result.max_devices,
      error:
        result.reason === 'limit_reached'
          ? 'Tu as déjà 2 appareils connectés sur ce compte.'
          : 'Impossible d’enregistrer cet appareil.',
    };
  } catch (err) {
    return {ok: false, reason: 'network_error', error: mapAuthErrorFr(err)};
  }
}

export async function fetchMyDevices(
  userId: string,
): Promise<AuthResult<RegisteredDevice[]>> {
  if (!supabase) {
    return {ok: false, error: 'Serveur Supabase non configuré.'};
  }
  try {
    const {data, error} = await supabase
      .from('devices')
      .select('user_id, device_id, label, derniere_connexion')
      .eq('user_id', userId)
      .order('derniere_connexion', {ascending: false});

    if (error) {
      return {ok: false, error: mapAuthErrorFr(error)};
    }
    return {ok: true, data: (data as RegisteredDevice[] | null) ?? []};
  } catch (err) {
    return {ok: false, error: mapAuthErrorFr(err)};
  }
}

export async function removeMyDevice(
  _userId: string,
  deviceId: string,
): Promise<AuthResult> {
  if (!supabase) {
    return {ok: false, error: 'Serveur Supabase non configuré.'};
  }
  try {
    const {data, error} = await supabase.rpc('remove_device', {
      p_device_id: deviceId,
    });

    if (error) {
      return {ok: false, error: mapAuthErrorFr(error)};
    }

    const result = (data ?? {}) as {
      ok?: boolean;
      reason?: string;
    };

    if (result.ok) {
      return {ok: true};
    }

    if (result.reason === 'cooldown_active') {
      return {
        ok: false,
        error: 'Tu peux retirer un appareil au maximum 1 fois tous les 7 jours.',
      };
    }
    if (result.reason === 'not_found') {
      return {ok: false, error: 'Appareil introuvable sur ce compte.'};
    }
    if (result.reason === 'not_authenticated') {
      return {ok: false, error: 'Connexion requise pour retirer un appareil.'};
    }
    return {ok: false, error: 'Impossible de retirer cet appareil.'};
  } catch (err) {
    return {ok: false, error: mapAuthErrorFr(err)};
  }
}

export async function joinWaitlist(
  emailInput: string,
  filiere: FiliereId,
): Promise<AuthResult<{alreadyRegistered?: boolean}>> {
  const email = emailInput.trim().toLowerCase();
  if (!isValidEmail(email)) {
    return {ok: false, error: 'Saisis une adresse e-mail valide.'};
  }
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      error:
        'Serveur Supabase non configuré. Ton e-mail sera envoyé une fois le serveur connecté.',
    };
  }
  try {
    const {error} = await supabase.from('waitlist').insert({email, filiere});
    if (error) {
      // Unique index idx_waitlist_email_filiere -> doublon déjà inscrit
      if (error.code === '23505') {
        return {ok: true, data: {alreadyRegistered: true}};
      }
      return {ok: false, error: mapAuthErrorFr(error)};
    }
    return {ok: true, data: {alreadyRegistered: false}};
  } catch (err) {
    return {ok: false, error: mapAuthErrorFr(err)};
  }
}
