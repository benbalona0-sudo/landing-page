import type {Session, User} from '@supabase/supabase-js';
import {useSyncExternalStore} from 'react';
import {hydrateProgressFromCloud, resetProgress} from './progressStore';
import {updateProfile} from './profileStore';
import {mergeRemoteSrsItems, resetSrsStore} from './srsStore';
import {isSupabaseConfigured, supabase} from '../lib/supabase';
import {
  fetchMyDevices,
  fetchRemoteProfile,
  minutesToDailyGoal,
  registerCurrentDevice,
  removeMyDevice,
  saveRemoteProfile,
  type RegisteredDevice,
  type RemoteProfile,
} from '../services/accountService';
import {getCurrentSession, getOrCreateDeviceId, signOutAccount} from '../services/authService';
import {
  clearCloudProgress,
  clearPendingSrsQueue,
  fetchCloudSrsItems,
  fetchTodayLessonCount,
  flushPendingSrsQueue,
  getPendingSrsCount,
  srsItemToCloudPayload,
  upsertCloudSrsPayloads,
} from '../services/progressSyncService';
import {
  FREE_SUBSCRIPTION,
  clearSubscriptionCache,
  fetchMyPayments,
  fetchServerSubscription,
  startPlusTrial,
  type PaymentRequestRecord,
  type SubscriptionSnapshot,
} from '../services/subscriptionService';
import {
  clearTrialMeta,
  readTrialMeta,
  saveTrialWindow,
  setPendingTrialAfterAuth,
} from '../config/trial';
import {flushQueuedReports} from '../services/feedbackService';
import {trackConfirmedPayments, trackEvent} from '../services/funnelService';
import {clearPremiumEntries} from '../services/premiumContentStore';
import {refreshContentBundle} from '../content/useContent';

export type ProgressSyncStatus = 'idle' | 'syncing' | 'synced' | 'offline';

export interface AuthState {
  initialized: boolean;
  isConfigured: boolean;
  previewBypass: boolean;
  session: Session | null;
  user: User | null;
  remoteProfile: RemoteProfile | null;
  devices: RegisteredDevice[];
  maxDevices: number;
  currentDeviceId: string;
  deviceLimitBlocked: boolean;
  syncError: string | null;
  progressSyncStatus: ProgressSyncStatus;
  pendingSyncCount: number;
  subscription: SubscriptionSnapshot;
  payments: PaymentRequestRecord[];
  trialNotice: {tone: 'success' | 'error'; message: string} | null;
}

const initialState: AuthState = {
  initialized: false,
  isConfigured: isSupabaseConfigured,
  previewBypass: false,
  session: null,
  user: null,
  remoteProfile: null,
  devices: [],
  maxDevices: 2,
  currentDeviceId: getOrCreateDeviceId(),
  deviceLimitBlocked: false,
  syncError: null,
  progressSyncStatus: 'idle',
  pendingSyncCount: getPendingSrsCount(),
  subscription: FREE_SUBSCRIPTION,
  payments: [],
  trialNotice: null,
};

let currentState: AuthState = initialState;
let initStarted = false;
let activeUserSyncId: string | null = null;
const listeners = new Set<() => void>();

function setState(patch: Partial<AuthState>): void {
  currentState = {...currentState, ...patch};
  listeners.forEach((listener) => listener());
}

async function syncUserProgress(userId: string): Promise<void> {
  setState({progressSyncStatus: 'syncing'});
  try {
    await flushPendingSrsQueue(userId);
    void flushQueuedReports(userId);
    const cloudRes = await fetchCloudSrsItems(userId);
    if (activeUserSyncId !== userId) {
      return;
    }

    if (!cloudRes.ok) {
      setState({
        progressSyncStatus: 'offline',
        pendingSyncCount: getPendingSrsCount(),
      });
      return;
    }

    const {localOnlyOrNewer} = mergeRemoteSrsItems(cloudRes.items);
    if (localOnlyOrNewer.length > 0) {
      const payloads = localOnlyOrNewer
        .map(({questionId, item}) =>
          srsItemToCloudPayload(questionId, item, item.dueNextSession ? false : true),
        )
        .filter((p): p is NonNullable<typeof p> => Boolean(p));
      await upsertCloudSrsPayloads(userId, payloads);
    }

    const lessonsToday = await fetchTodayLessonCount(userId);
    if (activeUserSyncId !== userId) {
      return;
    }

    hydrateProgressFromCloud({
      lessonsToday,
      totalCorrect: cloudRes.totalCorrect,
      totalAnswered: cloudRes.totalAnswered,
    });

    setState({
      progressSyncStatus: 'synced',
      pendingSyncCount: getPendingSrsCount(),
    });
  } catch {
    setState({
      progressSyncStatus: 'offline',
      pendingSyncCount: getPendingSrsCount(),
    });
  }
}

export function refreshPendingSyncCount(): void {
  setState({pendingSyncCount: getPendingSrsCount()});
}

async function syncAuthenticatedUser(session: Session): Promise<void> {
  const user = session.user;
  activeUserSyncId = user.id;

  const deviceResult = await registerCurrentDevice();
  if (activeUserSyncId !== user.id) {
    return;
  }

  const devicesRes = await fetchMyDevices(user.id);
  const profileRes = await fetchRemoteProfile(user.id);

  if (activeUserSyncId !== user.id) {
    return;
  }

  let remoteProfile = profileRes.ok ? profileRes.data ?? null : null;
  const devices = devicesRes.ok ? devicesRes.data ?? [] : [];

  if (remoteProfile && !remoteProfile.prenom.trim()) {
    const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
    const rawName =
      (typeof meta.prenom === 'string' && meta.prenom) ||
      (typeof meta.given_name === 'string' && meta.given_name) ||
      (typeof meta.full_name === 'string' && meta.full_name.trim().split(/\s+/)[0]) ||
      (typeof meta.name === 'string' && meta.name.trim().split(/\s+/)[0]) ||
      '';
    const cleanPrenom = rawName.trim().slice(0, 80);
    if (cleanPrenom) {
      const updated = await saveRemoteProfile(user.id, {prenom: cleanPrenom});
      if (updated.ok && updated.data) {
        remoteProfile = updated.data;
      }
    }
  }

  if (remoteProfile) {
    updateProfile({
      level: remoteProfile.niveau,
      dailyGoal: minutesToDailyGoal(remoteProfile.objectif_minutes),
    });
  }

  setState({
    session,
    user,
    remoteProfile,
    devices,
    maxDevices: deviceResult.maxDevices ?? 2,
    deviceLimitBlocked: !deviceResult.ok && deviceResult.reason === 'limit_reached',
    syncError:
      !deviceResult.ok && deviceResult.reason === 'network_error'
        ? deviceResult.error ?? null
        : null,
    initialized: true,
    previewBypass: false,
  });

  if (!(!deviceResult.ok && deviceResult.reason === 'limit_reached')) {
    void syncUserProgress(user.id);
    void syncUserSubscription(user.id).then((snap) => {
      if (activeUserSyncId !== user.id) return;
      const meta = readTrialMeta();
      if (meta.pendingAfterAuth && !snap.isActive) {
        void activatePlusTrial();
      } else if (meta.pendingAfterAuth && snap.isActive) {
        setPendingTrialAfterAuth(false);
      }
    });
  }
}

async function syncUserSubscription(userId: string): Promise<SubscriptionSnapshot> {
  const [subRes, payRes] = await Promise.all([
    fetchServerSubscription(userId),
    fetchMyPayments(userId),
  ]);

  if (activeUserSyncId !== userId) {
    return FREE_SUBSCRIPTION;
  }

  updateProfile({plusActive: subRes.snapshot.isActive});

  if (payRes.ok) {
    trackConfirmedPayments(payRes.payments);
  }

  setState({
    subscription: subRes.snapshot,
    payments: payRes.ok ? payRes.payments : currentState.payments,
  });

  return subRes.snapshot;
}

export function clearTrialNotice(): void {
  setState({trialNotice: null});
}

export async function activatePlusTrial(): Promise<{
  ok: boolean;
  error?: string;
  reason?: string;
  trialDays?: number;
}> {
  const userId = currentState.user?.id;
  if (!userId) {
    return {
      ok: false,
      reason: 'not_authenticated',
      error: 'Connecte-toi d’abord à ton compte pour démarrer l’essai gratuit.',
    };
  }

  // Assure que l'appareil courant est enregistré côté serveur avant start_plus_trial().
  const regRes = await registerCurrentDevice();
  if (!regRes.ok) {
    const errorMsg =
      regRes.reason === 'limit_reached'
        ? 'Limite d’appareils atteinte pour ce compte.'
        : regRes.error ?? 'Impossible d’enregistrer cet appareil.';
    setPendingTrialAfterAuth(false);
    setState({trialNotice: {tone: 'error', message: errorMsg}});
    return {ok: false, reason: regRes.reason, error: errorMsg};
  }

  const res = await startPlusTrial(userId);
  setPendingTrialAfterAuth(false);

  if (!res.ok || !res.snapshot) {
    const errorMsg = res.error ?? 'Impossible de démarrer l’essai gratuit.';
    setState({trialNotice: {tone: 'error', message: errorMsg}});
    return {ok: false, reason: res.reason, error: errorMsg};
  }

  const trialDays = res.trialDays ?? 3;
  if (res.snapshot.expiresAt) {
    saveTrialWindow(res.snapshot.expiresAt, trialDays, Date.now());
  }

  updateProfile({plusActive: res.snapshot.isActive});
  trackEvent('trial_started');
  setState({
    subscription: res.snapshot,
    trialNotice: {
      tone: 'success',
      message: `Essai gratuit activé pour ${trialDays} jours !`,
    },
  });

  return {ok: true, trialDays};
}

export async function refreshSubscription(): Promise<SubscriptionSnapshot> {
  const userId = currentState.user?.id;
  if (!userId) {
    updateProfile({plusActive: false});
    setState({subscription: FREE_SUBSCRIPTION, payments: []});
    return FREE_SUBSCRIPTION;
  }
  return syncUserSubscription(userId);
}

export async function refreshPayments(): Promise<void> {
  const userId = currentState.user?.id;
  if (!userId) {
    return;
  }
  const payRes = await fetchMyPayments(userId);
  if (payRes.ok) {
    trackConfirmedPayments(payRes.payments);
    setState({payments: payRes.payments});
  }
}

export function initAuth(): void {
  if (initStarted) {
    return;
  }
  initStarted = true;

  if (!isSupabaseConfigured || !supabase) {
    setState({initialized: true, isConfigured: false});
    return;
  }

  void getCurrentSession().then((session) => {
    if (session) {
      setState({session, user: session.user});
      void syncAuthenticatedUser(session);
    } else {
      setState({initialized: true, session: null, user: null});
    }
  });

  supabase.auth.onAuthStateChange((_event, session) => {
    if (!session) {
      activeUserSyncId = null;
      updateProfile({plusActive: false});
      setState({
        initialized: true,
        session: null,
        user: null,
        remoteProfile: null,
        devices: [],
        deviceLimitBlocked: false,
        syncError: null,
        progressSyncStatus: 'idle',
        subscription: FREE_SUBSCRIPTION,
        payments: [],
      });
      return;
    }

    setState({session, user: session.user});
    void syncAuthenticatedUser(session);
  });

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      const uid = currentState.user?.id;
      if (uid) {
        void syncUserProgress(uid);
        void syncUserSubscription(uid);
      }
    });
  }
}

export function enablePreviewBypass(): void {
  if (!isSupabaseConfigured) {
    setState({previewBypass: true});
  }
}

export function disablePreviewBypass(): void {
  setState({previewBypass: false});
}

export async function refreshDevices(): Promise<void> {
  const userId = currentState.user?.id;
  if (!userId) {
    return;
  }
  const devicesRes = await fetchMyDevices(userId);
  if (devicesRes.ok && devicesRes.data) {
    setState({devices: devicesRes.data});
  }
}

export async function refreshRemoteProfile(): Promise<void> {
  const userId = currentState.user?.id;
  if (!userId) {
    return;
  }
  const profileRes = await fetchRemoteProfile(userId);
  if (profileRes.ok) {
    setState({remoteProfile: profileRes.data ?? null});
  }
}

export function setLocalRemoteProfileCache(profile: RemoteProfile): void {
  setState({remoteProfile: profile});
}

export async function disconnectDeviceAndRetry(deviceId: string): Promise<{
  ok: boolean;
  error?: string;
}> {
  const userId = currentState.user?.id;
  if (!userId) {
    return {ok: false, error: 'Non connecté.'};
  }
  const delRes = await removeMyDevice(userId, deviceId);
  if (!delRes.ok) {
    return {ok: false, error: delRes.error};
  }

  const regRes = await registerCurrentDevice();
  const devicesRes = await fetchMyDevices(userId);
  setState({
    devices: devicesRes.ok && devicesRes.data ? devicesRes.data : currentState.devices,
    maxDevices: regRes.maxDevices ?? currentState.maxDevices,
    deviceLimitBlocked: !regRes.ok && regRes.reason === 'limit_reached',
    syncError: !regRes.ok && regRes.reason !== 'limit_reached' ? regRes.error ?? null : null,
  });

  if (!regRes.ok) {
    return {ok: false, error: regRes.error};
  }
  return {ok: true};
}

export async function retryDeviceRegistration(): Promise<{ok: boolean; error?: string}> {
  const userId = currentState.user?.id;
  if (!userId) {
    return {ok: false, error: 'Non connecté.'};
  }
  const regRes = await registerCurrentDevice();
  const devicesRes = await fetchMyDevices(userId);
  setState({
    devices: devicesRes.ok && devicesRes.data ? devicesRes.data : currentState.devices,
    maxDevices: regRes.maxDevices ?? currentState.maxDevices,
    deviceLimitBlocked: !regRes.ok && regRes.reason === 'limit_reached',
    syncError: !regRes.ok && regRes.reason !== 'limit_reached' ? regRes.error ?? null : null,
  });
  return {ok: regRes.ok, error: regRes.error};
}

export async function resetUserPointsAndProgress(): Promise<{
  ok: boolean;
  error?: string;
}> {
  const uid = currentState.user?.id;
  if (uid) {
    const cloudRes = await clearCloudProgress(uid);
    if (!cloudRes.ok) {
      return {ok: false, error: cloudRes.error ?? 'Impossible de réinitialiser sur le serveur.'};
    }
  }
  clearPendingSrsQueue();
  resetProgress();
  resetSrsStore();
  setState({pendingSyncCount: 0, progressSyncStatus: uid ? 'synced' : 'idle'});
  return {ok: true};
}

export async function logout(): Promise<void> {
  const uid = currentState.user?.id;
  if (uid) {
    await flushPendingSrsQueue(uid);
  }
  activeUserSyncId = null;
  await signOutAccount();
  clearPendingSrsQueue();
  clearSubscriptionCache();
  clearTrialMeta();
  await clearPremiumEntries();
  void refreshContentBundle();
  updateProfile({plusActive: false});
  resetProgress();
  resetSrsStore();
  setState({
    session: null,
    user: null,
    remoteProfile: null,
    devices: [],
    deviceLimitBlocked: false,
    syncError: null,
    previewBypass: false,
    progressSyncStatus: 'idle',
    pendingSyncCount: 0,
    subscription: FREE_SUBSCRIPTION,
    payments: [],
    trialNotice: null,
  });
}

export function getAuthState(): AuthState {
  return currentState;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAuth(): AuthState {
  return useSyncExternalStore(subscribe, getAuthState, () => initialState);
}
