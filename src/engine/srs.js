import engineConfig from './config.json';

export const DAY_MS = 24 * 60 * 60 * 1000;

const DEFAULT_INTERVALS_DAYS = engineConfig.srs.intervalsDays;
const MAX_BOX = engineConfig.srs.maxBox;

/**
 * @typedef {Object} SrsItem
 * @property {string} [questionId]
 * @property {number} box
 * @property {number} dueAt
 * @property {number} [lastAnsweredAt]
 * @property {boolean} [dueNextSession]
 * @property {number} [correctCount]
 * @property {number} [wrongCount]
 */

/**
 * Converts a timestamp or Date into milliseconds.
 * @param {number | Date | undefined | null} value
 * @returns {number}
 */
function toMs(value) {
  if (value instanceof Date) {
    return value.getTime();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  return Date.now();
}

/**
 * Returns the configured interval in days for a given SRS box (1..5).
 * @param {number} box
 * @param {Record<string, number>} [intervalsConfig]
 * @returns {number}
 */
export function getIntervalDays(box, intervalsConfig = DEFAULT_INTERVALS_DAYS) {
  const clamped = Math.max(1, Math.min(MAX_BOX, Math.floor(box)));
  const configured = intervalsConfig[String(clamped)];
  return typeof configured === 'number' && Number.isFinite(configured) && configured >= 0
    ? configured
    : 0;
}

/**
 * Returns true if an existing SRS item is due at `now`.
 * @param {SrsItem | null | undefined} srsItem
 * @param {number | Date} [now]
 * @returns {boolean}
 */
export function isDue(srsItem, now = Date.now()) {
  if (!srsItem || typeof srsItem !== 'object') {
    return false;
  }
  const nowMs = toMs(now);
  if (srsItem.dueNextSession === true) {
    return true;
  }
  if (typeof srsItem.dueAt !== 'number' || !Number.isFinite(srsItem.dueAt)) {
    return false;
  }
  return srsItem.dueAt <= nowMs;
}

/**
 * Computes the next SRS state after answering a question.
 * - Correct answer: advances box + 1 (capped at 5) and schedules dueAt by box interval.
 * - Wrong answer: resets to box 1 and marks due immediately for the next session.
 * @param {SrsItem | null | undefined} srsItem
 * @param {boolean} correct
 * @param {number | Date} [now]
 * @param {{ intervalsDays?: Record<string, number> }} [options]
 * @returns {SrsItem}
 */
export function updateAfterAnswer(srsItem, correct, now = Date.now(), options = {}) {
  const nowMs = toMs(now);
  const intervals = options.intervalsDays ?? DEFAULT_INTERVALS_DAYS;
  const previousBox =
    srsItem && typeof srsItem.box === 'number' && Number.isFinite(srsItem.box)
      ? Math.max(1, Math.min(MAX_BOX, Math.floor(srsItem.box)))
      : 1;
  const previousCorrect = srsItem?.correctCount ?? 0;
  const previousWrong = srsItem?.wrongCount ?? 0;

  if (correct) {
    const nextBox = Math.min(MAX_BOX, previousBox + 1);
    const intervalDays = getIntervalDays(nextBox, intervals);
    return {
      ...(srsItem?.questionId ? {questionId: srsItem.questionId} : {}),
      box: nextBox,
      dueAt: nowMs + intervalDays * DAY_MS,
      lastAnsweredAt: nowMs,
      dueNextSession: false,
      correctCount: previousCorrect + 1,
      wrongCount: previousWrong,
    };
  }

  const resetBox = 1;
  const resetDays = getIntervalDays(resetBox, intervals);
  return {
    ...(srsItem?.questionId ? {questionId: srsItem.questionId} : {}),
    box: resetBox,
    dueAt: nowMs + resetDays * DAY_MS,
    lastAnsweredAt: nowMs,
    dueNextSession: true,
    correctCount: previousCorrect,
    wrongCount: previousWrong + 1,
  };
}
