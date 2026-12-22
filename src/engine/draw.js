import {DAY_MS, isDue} from './srs.js';

const RECENT_HISTORY_LIMIT = 40;
const RECENT_WINDOW_MS = DAY_MS;

/**
 * Deterministic 32-bit hash for string or numeric seeds (FNV-1a).
 * @param {string | number} seed
 * @returns {number}
 */
function hashSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    return (seed >>> 0) || 1;
  }
  const str = String(seed ?? 'lumo-default-seed');
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

/**
 * Seeded pseudo-random generator (Mulberry32) returning [0, 1).
 * Same seed always produces the exact same sequence.
 * @param {string | number} seed
 * @returns {() => number}
 */
export function createSeededRng(seed) {
  let state = hashSeed(seed);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Weighted random sampling without replacement using a provided PRNG.
 * @template T
 * @param {Array<{ item: T; weight: number }>} entries
 * @param {number} limit
 * @param {() => number} rng
 * @returns {T[]}
 */
function weightedSample(entries, limit, rng) {
  const pool = entries.map((entry) => ({
    item: entry.item,
    weight: entry.weight > 0 ? entry.weight : 1,
  }));
  /** @type {T[]} */
  const picked = [];

  while (pool.length > 0 && picked.length < limit) {
    let totalWeight = 0;
    for (const entry of pool) {
      totalWeight += entry.weight;
    }

    let threshold = rng() * totalWeight;
    let chosenIndex = pool.length - 1;

    for (let i = 0; i < pool.length; i += 1) {
      threshold -= pool[i].weight;
      if (threshold <= 0) {
        chosenIndex = i;
        break;
      }
    }

    const [chosen] = pool.splice(chosenIndex, 1);
    picked.push(chosen.item);
  }

  return picked;
}

/**
 * Builds the set of recently answered question IDs:
 * any question in the last 40 answered entries OR answered within the last 24 hours.
 * @param {Array<string | { questionId: string; answeredAt?: number }>} history
 * @param {number} nowMs
 * @returns {Set<string>}
 */
function buildRecentExclusionSet(history, nowMs) {
  /** @type {Set<string>} */
  const excluded = new Set();
  if (!Array.isArray(history) || history.length === 0) {
    return excluded;
  }

  const normalized = history
    .map((entry, idx) => {
      if (typeof entry === 'string') {
        return {questionId: entry, answeredAt: null, idx};
      }
      if (entry && typeof entry === 'object' && typeof entry.questionId === 'string') {
        const ts =
          typeof entry.answeredAt === 'number' && Number.isFinite(entry.answeredAt)
            ? entry.answeredAt
            : null;
        return {questionId: entry.questionId, answeredAt: ts, idx};
      }
      return null;
    })
    .filter((item) => item !== null);

  // Sort chronologically (oldest -> newest) when timestamps exist so slice(-40) gets the latest 40
  const allHaveTimestamps = normalized.every((item) => item.answeredAt !== null);
  const chronological = allHaveTimestamps
    ? normalized.slice().sort((a, b) => (a.answeredAt ?? 0) - (b.answeredAt ?? 0) || a.idx - b.idx)
    : normalized;

  const last40 = chronological.slice(-RECENT_HISTORY_LIMIT);
  for (const item of last40) {
    excluded.add(item.questionId);
  }

  for (const item of chronological) {
    if (item.answeredAt !== null) {
      const age = nowMs - item.answeredAt;
      if (age >= 0 && age < RECENT_WINDOW_MS) {
        excluded.add(item.questionId);
      }
    }
  }

  return excluded;
}

function matchesModule(question, moduleId) {
  if (!moduleId) {
    return true;
  }
  const composite = question.axis ? `${question.axis}-${question.module}` : question.module;
  return question.module === moduleId || composite === moduleId;
}

/**
 * Draws questions for a learning session.
 * Order: due questions first, then new questions of the module.
 * Never returns a question appearing in the last 40 answered or last 24h unless it is due.
 * Uses weighted random selection with a deterministic seeded PRNG.
 *
 * @template {{ id: string; axis?: string; module?: string; difficulty?: number }} T
 * @param {{
 *   bank: T[];
 *   srsState?: Record<string, import('./srs.js').SrsItem>;
 *   history?: Array<string | { questionId: string; answeredAt?: number }>;
 *   now?: number;
 *   count?: number;
 *   moduleId?: string;
 *   seed?: string | number;
 * }} params
 * @returns {T[]}
 */
export function drawQuestions({
  bank = [],
  srsState = {},
  history = [],
  now = Date.now(),
  count = 5,
  moduleId,
  seed = 1,
}) {
  if (!Array.isArray(bank) || bank.length === 0 || count <= 0) {
    return [];
  }

  const nowMs = typeof now === 'number' && Number.isFinite(now) ? now : Date.now();
  const rng = createSeededRng(seed);
  const recentExcluded = buildRecentExclusionSet(history, nowMs);

  /** @type {Set<string>} */
  const seenIds = new Set();
  /** @type {Array<{ item: T; weight: number }>} */
  const dueEntries = [];
  /** @type {Array<{ item: T; weight: number }>} */
  const newEntries = [];

  for (const question of bank) {
    if (!question || typeof question.id !== 'string' || seenIds.has(question.id)) {
      continue;
    }
    if (!matchesModule(question, moduleId)) {
      continue;
    }
    seenIds.add(question.id);

    const srsItem = srsState[question.id];
    if (srsItem && isDue(srsItem, nowMs)) {
      // Lower box and older dueAt receive higher draw weight
      const box = typeof srsItem.box === 'number' ? Math.max(1, Math.min(5, srsItem.box)) : 1;
      const overdueDays =
        typeof srsItem.dueAt === 'number' ? Math.max(0, (nowMs - srsItem.dueAt) / DAY_MS) : 0;
      const weight = (6 - box) * 2 + Math.min(4, overdueDays) + (srsItem.dueNextSession ? 3 : 0);
      dueEntries.push({item: question, weight});
      continue;
    }

    // Not due: skip if in last 40 answered or last 24 hours
    if (recentExcluded.has(question.id)) {
      continue;
    }

    // New question (not yet tracked in SRS)
    if (!srsItem) {
      const difficulty =
        typeof question.difficulty === 'number' && question.difficulty >= 1
          ? question.difficulty
          : 1;
      const weight = Math.max(1, 4 - difficulty);
      newEntries.push({item: question, weight});
    }
  }

  const pickedDue = weightedSample(dueEntries, count, rng);
  const remaining = Math.max(0, count - pickedDue.length);
  const pickedNew = remaining > 0 ? weightedSample(newEntries, remaining, rng) : [];

  return [...pickedDue, ...pickedNew];
}
