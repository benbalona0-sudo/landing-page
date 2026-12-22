import engineConfig from './config.json';

const DAY_MS = 24 * 60 * 60 * 1000;
const XP_PER_CORRECT = engineConfig.scoring.xpPerCorrect;
const LESSON_BONUS = engineConfig.scoring.lessonCompletionBonus;
const XP_PER_LEVEL = engineConfig.scoring.xpPerLevel;

/**
 * Formats a timestamp or Date into a local calendar day key (YYYY-MM-DD).
 * @param {number | Date} now
 * @returns {string}
 */
export function toLocalCalendarDate(now = Date.now()) {
  const d = now instanceof Date ? now : new Date(now);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Computes exact integer calendar day difference between two YYYY-MM-DD strings.
 * @param {string} fromDateKey
 * @param {string} toDateKey
 * @returns {number}
 */
export function diffCalendarDays(fromDateKey, toDateKey) {
  const [fy, fm, fd] = fromDateKey.split('-').map(Number);
  const [ty, tm, td] = toDateKey.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / DAY_MS);
}

/**
 * Computes XP earned for a lesson:
 * 10 XP per correct answer + 10 XP bonus for completing the lesson.
 * @param {{ correctCount: number; completed?: boolean }} params
 * @returns {number}
 */
export function calculateLessonXp({correctCount, completed = true}) {
  const safeCorrect =
    typeof correctCount === 'number' && Number.isFinite(correctCount) && correctCount > 0
      ? Math.floor(correctCount)
      : 0;
  return safeCorrect * XP_PER_CORRECT + (completed ? LESSON_BONUS : 0);
}

/**
 * Computes user level from total XP: floor(totalXP / 100) + 1.
 * @param {number} totalXP
 * @returns {number}
 */
export function calculateLevel(totalXP) {
  const safeXp =
    typeof totalXP === 'number' && Number.isFinite(totalXP) && totalXP > 0
      ? Math.floor(totalXP)
      : 0;
  return Math.floor(safeXp / XP_PER_LEVEL) + 1;
}

/**
 * Returns level and current level progress percentage.
 * @param {number} totalXP
 * @returns {{ level: number; totalXP: number; xpInLevel: number; xpForNextLevel: number; percent: number }}
 */
export function getLevelProgress(totalXP) {
  const safeXp =
    typeof totalXP === 'number' && Number.isFinite(totalXP) && totalXP > 0
      ? Math.floor(totalXP)
      : 0;
  const level = calculateLevel(safeXp);
  const xpInLevel = safeXp % XP_PER_LEVEL;
  const percent = Math.round((xpInLevel / XP_PER_LEVEL) * 100);
  return {
    level,
    totalXP: safeXp,
    xpInLevel,
    xpForNextLevel: XP_PER_LEVEL,
    percent,
  };
}

/**
 * @typedef {Object} StreakState
 * @property {number} streak
 * @property {string | null} lastLessonDate
 * @property {number | null} lastSeenAt
 */

/**
 * Updates streak after finishing a lesson on a device date, with lastSeenAt clock-rollback protection:
 * - If now < lastSeenAt (device clock moved backwards), streak is preserved without incrementing.
 * - Increases once per calendar day when at least one lesson is finished.
 * - Resets to 1 after a missed calendar day (deltaDays > 1).
 *
 * @param {StreakState} state
 * @param {number | Date} [now]
 * @returns {StreakState & { clockRollback: boolean }}
 */
export function updateStreakOnLessonComplete(state, now = Date.now()) {
  const nowMs = now instanceof Date ? now.getTime() : now;
  const currentStreak =
    typeof state?.streak === 'number' && Number.isFinite(state.streak) && state.streak >= 0
      ? Math.floor(state.streak)
      : 0;
  const lastLessonDate = state?.lastLessonDate ?? null;
  const lastSeenAt =
    typeof state?.lastSeenAt === 'number' && Number.isFinite(state.lastSeenAt)
      ? state.lastSeenAt
      : null;

  // Clock-rollback protection: never break or double-count if clock went backwards
  if (lastSeenAt !== null && nowMs < lastSeenAt) {
    return {
      streak: currentStreak,
      lastLessonDate,
      lastSeenAt,
      clockRollback: true,
    };
  }

  const todayKey = toLocalCalendarDate(nowMs);

  if (!lastLessonDate) {
    return {
      streak: 1,
      lastLessonDate: todayKey,
      lastSeenAt: nowMs,
      clockRollback: false,
    };
  }

  const deltaDays = diffCalendarDays(lastLessonDate, todayKey);

  // Additional protection if date moved backwards despite monotonic timestamp
  if (deltaDays < 0) {
    return {
      streak: currentStreak,
      lastLessonDate,
      lastSeenAt: nowMs,
      clockRollback: true,
    };
  }

  // Same calendar day: streak already counted today
  if (deltaDays === 0) {
    return {
      streak: Math.max(1, currentStreak),
      lastLessonDate,
      lastSeenAt: nowMs,
      clockRollback: false,
    };
  }

  // Consecutive calendar day: increment by 1
  if (deltaDays === 1) {
    return {
      streak: currentStreak + 1,
      lastLessonDate: todayKey,
      lastSeenAt: nowMs,
      clockRollback: false,
    };
  }

  // Missed one or more calendar days: reset to 1
  return {
    streak: 1,
    lastLessonDate: todayKey,
    lastSeenAt: nowMs,
    clockRollback: false,
  };
}

/**
 * Pure combined scoring update when finishing a lesson.
 * @param {{ totalXP: number; streak: number; lastLessonDate: string | null; lastSeenAt: number | null }} state
 * @param {{ correctCount: number; completed?: boolean; now?: number | Date }} result
 */
export function applyLessonResult(state, {correctCount, completed = true, now = Date.now()}) {
  const earnedXP = calculateLessonXp({correctCount, completed});
  const baseXP =
    typeof state?.totalXP === 'number' && Number.isFinite(state.totalXP) && state.totalXP > 0
      ? Math.floor(state.totalXP)
      : 0;
  const totalXP = baseXP + earnedXP;
  const level = calculateLevel(totalXP);

  if (!completed) {
    const nowMs = now instanceof Date ? now.getTime() : now;
    const prevLastSeen = state?.lastSeenAt ?? null;
    const rollback = prevLastSeen !== null && nowMs < prevLastSeen;
    return {
      earnedXP,
      totalXP,
      level,
      streak: state?.streak ?? 0,
      lastLessonDate: state?.lastLessonDate ?? null,
      lastSeenAt: rollback ? prevLastSeen : nowMs,
      clockRollback: rollback,
    };
  }

  const nextStreak = updateStreakOnLessonComplete(
    {
      streak: state?.streak ?? 0,
      lastLessonDate: state?.lastLessonDate ?? null,
      lastSeenAt: state?.lastSeenAt ?? null,
    },
    now,
  );

  return {
    earnedXP,
    totalXP,
    level,
    ...nextStreak,
  };
}
