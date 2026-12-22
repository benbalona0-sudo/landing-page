import {useSyncExternalStore} from 'react';
import {syncSoundEnabled} from '../ui/sound';

export type TrackId = 'informatique' | 'anglais-general';
export type UpcomingTrackId = 'sante' | 'finance';
export type LevelId = 'debutant' | 'intermediaire' | 'avance';
export type DailyGoal = 1 | 2 | 3;
export type ThemeMode = 'dark' | 'light';
export type UpdateMode = 'auto' | 'wifi';

export const FREE_WORDS_DAILY_LIMIT = 3;
export const PLUS_PRICE_WEEKLY = '300 F / semaine';

export const TRACK_LABELS: Record<TrackId, string> = {
  informatique: 'Anglais · Informatique',
  'anglais-general': 'Anglais général',
};

export interface UserProfile {
  onboarded: boolean;
  track: TrackId | null;
  level: LevelId | null;
  dailyGoal: DailyGoal;
  notifiedTracks: UpcomingTrackId[];
  updateMode: UpdateMode;
  plusActive: boolean;
  theme: ThemeMode;
  soundEnabled: boolean;
}

const STORAGE_KEY = 'lumo.profile.v1';

const DEFAULT_PROFILE: UserProfile = {
  onboarded: false,
  track: null,
  level: null,
  dailyGoal: 2,
  notifiedTracks: [],
  updateMode: 'auto',
  plusActive: false,
  theme: 'dark',
  soundEnabled: true,
};

function isValidTrack(value: unknown): value is TrackId {
  return value === 'informatique' || value === 'anglais-general';
}

function isValidLevel(value: unknown): value is LevelId {
  return value === 'debutant' || value === 'intermediaire' || value === 'avance';
}

function isValidDailyGoal(value: unknown): value is DailyGoal {
  return value === 1 || value === 2 || value === 3;
}

function isValidTheme(value: unknown): value is ThemeMode {
  return value === 'dark' || value === 'light';
}

function isValidUpdateMode(value: unknown): value is UpdateMode {
  return value === 'auto' || value === 'wifi';
}

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') {
    return;
  }
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'light' ? '#F1F5F9' : '#0F172A');
  }
}

function readStoredProfile(): UserProfile {
  if (typeof window === 'undefined') {
    return DEFAULT_PROFILE;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return DEFAULT_PROFILE;
    }

    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    const notifiedTracks = Array.isArray(parsed.notifiedTracks)
      ? parsed.notifiedTracks.filter(
          (item): item is UpcomingTrackId => item === 'sante' || item === 'finance',
        )
      : [];

    return {
      onboarded: Boolean(parsed.onboarded),
      track: isValidTrack(parsed.track) ? parsed.track : null,
      level: isValidLevel(parsed.level) ? parsed.level : null,
      dailyGoal: isValidDailyGoal(parsed.dailyGoal) ? parsed.dailyGoal : 2,
      notifiedTracks,
      updateMode: isValidUpdateMode(parsed.updateMode) ? parsed.updateMode : 'auto',
      // L'abonnement est décidé uniquement par le serveur Supabase (subscriptions).
      plusActive: false,
      theme: isValidTheme(parsed.theme) ? parsed.theme : 'dark',
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
    };
  } catch {
    return DEFAULT_PROFILE;
  }
}

let currentProfile: UserProfile = readStoredProfile();
applyThemeToDocument(currentProfile.theme);
syncSoundEnabled(currentProfile.soundEnabled);

const listeners = new Set<() => void>();

function persistProfile(next: UserProfile): void {
  currentProfile = next;
  applyThemeToDocument(next.theme);
  syncSoundEnabled(next.soundEnabled);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota / privacy mode errors cleanly
    }
  }
  listeners.forEach((listener) => listener());
}

export function getProfile(): UserProfile {
  return currentProfile;
}

export function updateProfile(patch: Partial<UserProfile>): UserProfile {
  const next: UserProfile = {
    ...currentProfile,
    ...patch,
  };
  persistProfile(next);
  return next;
}

export function toggleTheme(): ThemeMode {
  const nextTheme: ThemeMode = currentProfile.theme === 'dark' ? 'light' : 'dark';
  updateProfile({theme: nextTheme});
  return nextTheme;
}

export function markTrackNotified(trackId: UpcomingTrackId): UserProfile {
  if (currentProfile.notifiedTracks.includes(trackId)) {
    return currentProfile;
  }
  return updateProfile({
    notifiedTracks: [...currentProfile.notifiedTracks, trackId],
  });
}

export function completeOnboarding(choices: {
  track: TrackId;
  level: LevelId;
  dailyGoal: DailyGoal;
}): UserProfile {
  return updateProfile({
    track: choices.track,
    level: choices.level,
    dailyGoal: choices.dailyGoal,
    onboarded: true,
  });
}

export function resetProfile(): UserProfile {
  persistProfile(DEFAULT_PROFILE);
  return currentProfile;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useProfile(): UserProfile {
  return useSyncExternalStore(subscribe, getProfile, () => DEFAULT_PROFILE);
}
