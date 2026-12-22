import {useSyncExternalStore} from 'react';
import {applyLessonResult, calculateLevel} from '../engine/scoring.js';
import {FREE_WORDS_DAILY_LIMIT} from './profileStore';

export type AxisId = string;
export type BadgeId = 'premier-pas' | 'serie-7j' | 'sans-faute';

export interface ProgressState {
  streak: number;
  xp: number;
  level: number;
  lessonsDone: number;
  dailyDate: string;
  lessonsToday: number;
  freeWordsToday: number;
  freeWordsLimit: number;
  lastLessonDate: string | null;
  lastSeenAt: number | null;
  weeklyActivity: [boolean, boolean, boolean, boolean, boolean, boolean, boolean];
  completedModules: string[];
  axisProgress: Record<AxisId, number>;
  unlockedBadges: BadgeId[];
}

const STORAGE_KEY = 'lumo.progress.v1';

function getTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function createDefaultProgress(): ProgressState {
  return {
    streak: 0,
    xp: 0,
    level: 1,
    lessonsDone: 0,
    dailyDate: getTodayIso(),
    lessonsToday: 0,
    freeWordsToday: 0,
    freeWordsLimit: FREE_WORDS_DAILY_LIMIT,
    lastLessonDate: null,
    lastSeenAt: null,
    weeklyActivity: [false, false, false, false, false, false, false],
    completedModules: [],
    axisProgress: {
      culture: 0,
      python: 0,
      web: 0,
      logique: 0,
      universite: 0,
      quotidien: 0,
      travail: 0,
      communication: 0,
    },
    unlockedBadges: [],
  };
}

function sanitizeNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : fallback;
}

function sanitizePercent(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(100, Math.round(value)))
    : 0;
}

function readStoredProgress(): ProgressState {
  const defaults = createDefaultProgress();
  if (typeof window === 'undefined') {
    return defaults;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return defaults;
    }

    const parsed = JSON.parse(raw) as Partial<ProgressState>;
    const today = getTodayIso();
    const sameDay = parsed.dailyDate === today;

    const weeklyActivity: ProgressState['weeklyActivity'] =
      Array.isArray(parsed.weeklyActivity) && parsed.weeklyActivity.length === 7
        ? [
            Boolean(parsed.weeklyActivity[0]),
            Boolean(parsed.weeklyActivity[1]),
            Boolean(parsed.weeklyActivity[2]),
            Boolean(parsed.weeklyActivity[3]),
            Boolean(parsed.weeklyActivity[4]),
            Boolean(parsed.weeklyActivity[5]),
            Boolean(parsed.weeklyActivity[6]),
          ]
        : defaults.weeklyActivity;

    const completedModules = Array.isArray(parsed.completedModules)
      ? parsed.completedModules.filter((m): m is string => typeof m === 'string')
      : [];

    const unlockedBadges = Array.isArray(parsed.unlockedBadges)
      ? parsed.unlockedBadges.filter(
          (b): b is BadgeId =>
            b === 'premier-pas' || b === 'serie-7j' || b === 'sans-faute',
        )
      : [];

    const rawAxis =
      parsed.axisProgress && typeof parsed.axisProgress === 'object'
        ? parsed.axisProgress
        : ({} as Record<string, unknown>);

    const axisProgress: Record<string, number> = {
      ...defaults.axisProgress,
    };
    for (const [key, val] of Object.entries(rawAxis)) {
      if (typeof key === 'string' && key.length > 0) {
        axisProgress[key] = sanitizePercent(val);
      }
    }

    const xp = sanitizeNumber(parsed.xp, 0);

    return {
      streak: sanitizeNumber(parsed.streak, 0),
      xp,
      level: calculateLevel(xp),
      lessonsDone: sanitizeNumber(parsed.lessonsDone, 0),
      dailyDate: today,
      lessonsToday: sameDay ? sanitizeNumber(parsed.lessonsToday, 0) : 0,
      freeWordsToday: sameDay ? sanitizeNumber(parsed.freeWordsToday, 0) : 0,
      freeWordsLimit: FREE_WORDS_DAILY_LIMIT,
      lastLessonDate:
        typeof parsed.lastLessonDate === 'string' ? parsed.lastLessonDate : null,
      lastSeenAt:
        typeof parsed.lastSeenAt === 'number' && Number.isFinite(parsed.lastSeenAt)
          ? parsed.lastSeenAt
          : null,
      weeklyActivity,
      completedModules,
      axisProgress,
      unlockedBadges,
    };
  } catch {
    return defaults;
  }
}

let currentProgress: ProgressState = readStoredProgress();
const SERVER_SNAPSHOT = createDefaultProgress();
const listeners = new Set<() => void>();

function persistProgress(next: ProgressState): void {
  currentProgress = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }
  listeners.forEach((listener) => listener());
}

export function getProgress(): ProgressState {
  return currentProgress;
}

export function updateProgress(patch: Partial<ProgressState>): ProgressState {
  const next: ProgressState = {
    ...currentProgress,
    ...patch,
  };
  persistProgress(next);
  return next;
}

export function recordFreeWordUsed(): ProgressState {
  const today = getTodayIso();
  const sameDay = currentProgress.dailyDate === today;
  const baseWords = sameDay ? currentProgress.freeWordsToday : 0;
  const next: ProgressState = {
    ...currentProgress,
    dailyDate: today,
    freeWordsToday: Math.min(FREE_WORDS_DAILY_LIMIT, baseWords + 1),
    freeWordsLimit: FREE_WORDS_DAILY_LIMIT,
  };
  persistProgress(next);
  return next;
}

export function completeLessonProgress(input: {
  moduleId: string;
  axisId: AxisId;
  totalModulesInAxis: number;
  correctCount: number;
  now?: number;
  incrementDailyCount?: boolean;
}): {earnedXP: number; next: ProgressState} {
  const now = input.now ?? Date.now();
  const today = getTodayIso();
  const sameDay = currentProgress.dailyDate === today;
  const shouldIncrementDaily = input.incrementDailyCount !== false;

  const scoringResult = applyLessonResult(
    {
      totalXP: currentProgress.xp,
      streak: currentProgress.streak,
      lastLessonDate: currentProgress.lastLessonDate,
      lastSeenAt: currentProgress.lastSeenAt,
    },
    {
      correctCount: input.correctCount,
      completed: true,
      now,
    },
  );

  const completedModules = currentProgress.completedModules.includes(input.moduleId)
    ? currentProgress.completedModules.slice()
    : [...currentProgress.completedModules, input.moduleId];

  const completedInAxis = completedModules.filter((id) =>
    id.startsWith(`${input.axisId}-`),
  ).length;
  const axisTotal = Math.max(1, input.totalModulesInAxis);
  const axisPercent = Math.min(100, Math.round((completedInAxis / axisTotal) * 100));

  const weekdayIndex = (new Date(now).getDay() + 6) % 7;
  const weeklyActivity = [...currentProgress.weeklyActivity] as ProgressState['weeklyActivity'];
  weeklyActivity[weekdayIndex] = true;

  const currentLessonsToday = sameDay ? currentProgress.lessonsToday : 0;
  const nextLessonsToday = shouldIncrementDaily
    ? currentLessonsToday + 1
    : Math.max(1, currentLessonsToday);

  const next: ProgressState = {
    ...currentProgress,
    xp: scoringResult.totalXP,
    level: scoringResult.level,
    streak: scoringResult.streak,
    lastLessonDate: scoringResult.lastLessonDate,
    lastSeenAt: scoringResult.lastSeenAt,
    lessonsDone: currentProgress.lessonsDone + 1,
    dailyDate: today,
    lessonsToday: nextLessonsToday,
    freeWordsToday: sameDay ? currentProgress.freeWordsToday : 0,
    freeWordsLimit: FREE_WORDS_DAILY_LIMIT,
    weeklyActivity,
    completedModules,
    axisProgress: {
      ...currentProgress.axisProgress,
      [input.axisId]: Math.max(
        currentProgress.axisProgress[input.axisId] ?? 0,
        axisPercent,
      ),
    },
  };

  persistProgress(next);
  return {earnedXP: scoringResult.earnedXP, next};
}

export function hydrateProgressFromCloud(input: {
  lessonsToday?: number | null;
  totalCorrect?: number;
  totalAnswered?: number;
}): ProgressState {
  const today = getTodayIso();
  const sameDay = currentProgress.dailyDate === today;
  const baselineXp = Math.max(0, Math.floor((input.totalCorrect ?? 0) * 10));
  const nextXp = Math.max(currentProgress.xp, baselineXp);
  const baselineLessonsDone = Math.ceil((input.totalAnswered ?? 0) / 10);
  const nextLessonsDone = Math.max(currentProgress.lessonsDone, baselineLessonsDone);
  const localLessonsToday = sameDay ? currentProgress.lessonsToday : 0;
  const nextLessonsToday =
    typeof input.lessonsToday === 'number' && Number.isFinite(input.lessonsToday)
      ? Math.max(0, Math.floor(input.lessonsToday))
      : localLessonsToday;

  const next: ProgressState = {
    ...currentProgress,
    dailyDate: today,
    xp: nextXp,
    level: calculateLevel(nextXp),
    lessonsDone: nextLessonsDone,
    lessonsToday: nextLessonsToday,
  };
  persistProgress(next);
  return next;
}

export function resetProgress(): ProgressState {
  const fresh = createDefaultProgress();
  persistProgress(fresh);
  return fresh;
}

export function getLevelInfo(xp: number): {level: number; percent: number} {
  const safeXp = Math.max(0, Math.floor(xp));
  const xpPerLevel = 100;
  return {
    level: Math.floor(safeXp / xpPerLevel) + 1,
    percent: safeXp % xpPerLevel,
  };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useProgress(): ProgressState {
  return useSyncExternalStore(subscribe, getProgress, () => SERVER_SNAPSHOT);
}
