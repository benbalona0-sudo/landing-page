import {VALID_QUESTION_TYPES} from '../content/loader.js';
import {createSeededRng, drawQuestions} from './draw.js';

/**
 * @typedef {'mixte' | 'questions' | 'traduction' | 'completer'} SessionMode
 */

export const MIXED_QUOTA = Object.freeze({
  qcm: 4,
  vrai_faux: 2,
  completer: 2,
  traduction: 2,
});

export const SESSION_MODE_LABELS = Object.freeze({
  mixte: 'Mixte',
  questions: 'Questions',
  traduction: 'Traduction',
  completer: 'Compléter',
});

/**
 * Deterministically shuffles an array using the provided seeded RNG.
 * @template T
 * @param {T[]} items
 * @param {() => number} rng
 * @returns {T[]}
 */
function shuffleWithRng(items, rng) {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function escapeRegExp(string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isWordEntryItem(q) {
  if (!q || typeof q !== 'object') return false;
  if (q.isWordEntry === false) return false;
  const hasTermPair =
    typeof q.term_en === 'string' &&
    q.term_en.trim().length > 0 &&
    typeof q.term_fr === 'string' &&
    q.term_fr.trim().length > 0;
  if (!hasTermPair) return false;
  if (q.isWordEntry === true) return true;
  const hasLegacyQuizShape =
    Array.isArray(q.choices) ||
    typeof q.question === 'string' ||
    typeof q.statement === 'string' ||
    typeof q.sentence === 'string';
  return !hasLegacyQuizShape;
}

function pickUniqueDistractors(pool, fieldName, ownValue, count, seed) {
  const ownLower = ownValue.trim().toLowerCase();
  const seen = new Set([ownLower]);
  const candidates = [];

  for (const item of pool) {
    if (!item || typeof item[fieldName] !== 'string') continue;
    const rawVal = item[fieldName].trim();
    if (!rawVal) continue;
    const lower = rawVal.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    candidates.push(rawVal);
  }

  return shuffleWithRng(candidates, createSeededRng(seed)).slice(0, count);
}

/**
 * Expands word entries into multiple question types while leaving legacy quiz entries intact:
 * - en_fr QCM (term_en prompt, French choices)
 * - fr_en QCM (term_fr prompt, English choices)
 * - completer (example_en with term_en hidden as ___)
 * - traduction fr_en (show term_fr, type term_en)
 * Distractors come from other words in the same field/bank.
 * @param {any[]} bank
 * @param {any[]} allBank
 * @returns {any[]}
 */
function expandBankWithAllTypes(bank, allBank = bank) {
  if (!Array.isArray(bank) || bank.length === 0) return bank;
  const distractorPool = Array.isArray(allBank) && allBank.length > 0 ? allBank : bank;
  const expanded = [];

  for (const q of bank) {
    if (!isWordEntryItem(q)) {
      if (q) expanded.push(q);
      continue;
    }

    const termEn = q.term_en.trim();
    const termFr = q.term_fr.trim();
    const definitionEn = typeof q.definition_en === 'string' ? q.definition_en.trim() : '';
    const exampleEn = typeof q.example_en === 'string' ? q.example_en.trim() : '';
    const exampleFr = typeof q.example_fr === 'string' ? q.example_fr.trim() : '';
    const sameFieldPool = q.field
      ? distractorPool.filter((other) => other && (!other.field || other.field === q.field))
      : distractorPool;

    // 1. English to French QCM (en_fr)
    const chosenFr = pickUniqueDistractors(sameFieldPool, 'term_fr', termFr, 3, `${q.id}-dist-fr`);
    if (chosenFr.length > 0) {
      const frChoices = shuffleWithRng([termFr, ...chosenFr], createSeededRng(`${q.id}-choices-fr`));
      const frAnswerIndex = frChoices.indexOf(termFr);

      expanded.push({
        ...q,
        id: `${q.id}__qcm_en_fr`,
        wordId: q.id,
        type: 'qcm',
        direction: 'en_fr',
        question: `Comment traduit-on « ${termEn} » ?`,
        choices: frChoices,
        answer_index: frAnswerIndex >= 0 ? frAnswerIndex : 0,
        audioText: termEn,
        exampleEn: exampleEn || undefined,
        hint: definitionEn || undefined,
        explanation_fr: `« ${termEn} » = ${termFr}.${definitionEn ? ` ${definitionEn}` : ''}`,
      });
    }

    // 2. French to English QCM (fr_en)
    const chosenEn = pickUniqueDistractors(sameFieldPool, 'term_en', termEn, 3, `${q.id}-dist-en`);
    if (chosenEn.length > 0) {
      const enChoices = shuffleWithRng([termEn, ...chosenEn], createSeededRng(`${q.id}-choices-en`));
      const enAnswerIndex = enChoices.indexOf(termEn);

      expanded.push({
        ...q,
        id: `${q.id}__qcm_fr_en`,
        wordId: q.id,
        type: 'qcm',
        direction: 'fr_en',
        question: `Comment dit-on « ${termFr} » en anglais ?`,
        choices: enChoices,
        answer_index: enAnswerIndex >= 0 ? enAnswerIndex : 0,
        hint: definitionEn || undefined,
        explanation_fr: `En anglais : « ${termEn} » (${termFr}).${definitionEn ? ` ${definitionEn}` : ''}`,
      });
    }

    // 3. Sentence completion (completer): show example_en with term_en hidden as ___
    if (exampleEn && exampleEn.toLowerCase().includes(termEn.toLowerCase())) {
      const sentenceText = exampleEn.replace(new RegExp(escapeRegExp(termEn), 'gi'), '___');
      expanded.push({
        ...q,
        id: `${q.id}__completer`,
        wordId: q.id,
        type: 'completer',
        sentence: sentenceText,
        accepted_answers: [termEn],
        hint: exampleFr || definitionEn || undefined,
        audioText: termEn,
        exampleEn,
        explanation_fr: `« ${termEn} » (${termFr}).${exampleFr ? ` ${exampleFr}` : ''}`,
      });
    }

    // 4. Typed answer (traduction): show term_fr, user types term_en
    expanded.push({
      ...q,
      id: `${q.id}__traduction`,
      wordId: q.id,
      type: 'traduction',
      direction: 'fr_en',
      prompt: termFr,
      accepted_answers: [termEn],
      hint: definitionEn || undefined,
      audioText: termEn,
      exampleEn: exampleEn || undefined,
      explanation_fr: `« ${termFr} » = « ${termEn} ».${definitionEn ? ` ${definitionEn}` : ''}`,
    });
  }
  return expanded;
}

function getWordKey(item) {
  if (!item || typeof item !== 'object') return '';
  const raw = item.term_en || item.englishTerm || item.wordId || item.id || '';
  return String(raw).trim().toLowerCase();
}

/**
 * Ensures that the same word/term is never repeated twice in a row.
 * @template {{ term_en?: string; englishTerm?: string; wordId?: string; id?: string }} T
 * @param {T[]} items
 * @returns {T[]}
 */
function ensureNoConsecutiveRepetition(items) {
  if (!Array.isArray(items) || items.length <= 1) return items;
  const result = [...items];
  for (let i = 1; i < result.length; i += 1) {
    const prevKey = getWordKey(result[i - 1]);
    const currKey = getWordKey(result[i]);
    if (prevKey && prevKey === currKey) {
      const nextKey = i + 1 < result.length ? getWordKey(result[i + 1]) : '';
      let swapIdx = -1;
      for (let j = i + 1; j < result.length; j += 1) {
        const candidateKey = getWordKey(result[j]);
        const jPrevKey = getWordKey(result[j - 1]);
        const jNextKey = j + 1 < result.length ? getWordKey(result[j + 1]) : '';
        if (
          candidateKey !== prevKey &&
          candidateKey !== nextKey &&
          currKey !== jPrevKey &&
          currKey !== jNextKey
        ) {
          swapIdx = j;
          break;
        }
      }
      if (swapIdx === -1) {
        for (let j = i + 1; j < result.length; j += 1) {
          if (getWordKey(result[j]) !== prevKey) {
            swapIdx = j;
            break;
          }
        }
      }
      if (swapIdx !== -1) {
        const temp = result[i];
        result[i] = result[swapIdx];
        result[swapIdx] = temp;
      }
    }
  }
  return result;
}

/**
 * Filters a question bank to strictly supported types, warning in console if an unknown type appears.
 * @template {{ id: string; type?: string }} T
 * @param {T[]} bank
 * @returns {T[]}
 */
export function filterSupportedQuestions(bank) {
  /** @type {T[]} */
  const valid = [];
  if (!Array.isArray(bank)) {
    return valid;
  }
  for (const question of bank) {
    if (!question || typeof question.type !== 'string' || !VALID_QUESTION_TYPES.has(question.type)) {
      if (typeof console !== 'undefined' && typeof console.warn === 'function') {
        console.warn(
          `[Session] Question "${question?.id ?? '(sans id)'}" ignorée : type inconnu "${String(question?.type)}".`,
        );
      }
      continue;
    }
    valid.push(question);
  }
  return valid;
}

/**
 * Picks up to `count` questions from `pool` using SRS + recency exclusion (`drawQuestions`),
 * rotating least-recently-seen questions ONLY if fewer than `count` unseen/due remain,
 * and never repeating any ID already in `alreadyPickedIds`.
 *
 * @template {{ id: string; axis?: string; module?: string; difficulty?: number }} T
 * @param {{
 *   pool: T[];
 *   srsState?: Record<string, import('./srs.js').SrsItem>;
 *   history?: Array<string | { questionId: string; answeredAt?: number }>;
 *   now: number;
 *   count: number;
 *   moduleId?: string;
 *   seed: string;
 *   alreadyPickedIds: Set<string>;
 * }} params
 * @returns {T[]}
 */
function drawFromPoolWithRotation({
  pool,
  srsState = {},
  history = [],
  now,
  count,
  moduleId,
  seed,
  alreadyPickedIds,
}) {
  if (count <= 0 || pool.length === 0) {
    return [];
  }

  const eligible = pool.filter((q) => !alreadyPickedIds.has(q.id));
  if (eligible.length === 0) {
    return [];
  }

  const drawn = drawQuestions({
    bank: eligible,
    srsState,
    history,
    now,
    count,
    moduleId,
    seed,
  });

  for (const q of drawn) {
    alreadyPickedIds.add(q.id);
  }

  if (drawn.length >= count) {
    return drawn.slice(0, count);
  }

  // Fallback rotation within the same pool when user has already seen all recent questions
  const rng = createSeededRng(`${seed}-rotate`);
  const remaining = shuffleWithRng(
    eligible.filter((q) => !alreadyPickedIds.has(q.id)),
    rng,
  ).sort((a, b) => {
    const boxA = srsState[a.id]?.box ?? 0;
    const boxB = srsState[b.id]?.box ?? 0;
    if (boxA !== boxB) return boxA - boxB;
    const tsA = srsState[a.id]?.lastAnsweredAt ?? 0;
    const tsB = srsState[b.id]?.lastAnsweredAt ?? 0;
    return tsA - tsB;
  });

  const needed = count - drawn.length;
  const extra = remaining.slice(0, needed);
  for (const q of extra) {
    alreadyPickedIds.add(q.id);
  }
  return [...drawn, ...extra];
}

/**
 * Checks if a question belongs to a given "Par type" mode.
 * @param {string} questionType
 * @param {SessionMode} mode
 * @returns {boolean}
 */
export function matchesSessionMode(questionType, mode) {
  if (mode === 'mixte') {
    return VALID_QUESTION_TYPES.has(questionType);
  }
  if (mode === 'questions') {
    return questionType === 'qcm' || questionType === 'vrai_faux';
  }
  return questionType === mode;
}

/**
 * Computes the count available for each session mode inside a question bank.
 * @template {{ id: string; type?: string }} T
 * @param {T[]} bank
 * @param {T[]} [allBank]
 * @returns {{ mixte: number; questions: number; traduction: number; completer: number; byType: { qcm: number; vrai_faux: number; traduction: number; completer: number } }}
 */
export function getModeAvailability(bank, allBank = bank) {
  const expanded = expandBankWithAllTypes(bank, allBank);
  const safeBank = Array.isArray(expanded)
    ? expanded.filter((q) => q && typeof q.type === 'string' && VALID_QUESTION_TYPES.has(q.type))
    : [];
  let qcm = 0;
  let vrai_faux = 0;
  let traduction = 0;
  let completer = 0;
  for (const q of safeBank) {
    if (q.type === 'qcm') qcm += 1;
    else if (q.type === 'vrai_faux') vrai_faux += 1;
    else if (q.type === 'traduction') traduction += 1;
    else if (q.type === 'completer') completer += 1;
  }
  return {
    mixte: safeBank.length,
    questions: qcm + vrai_faux,
    traduction,
    completer,
    byType: {qcm, vrai_faux, traduction, completer},
  };
}

/**
 * Builds an offline quiz session in either:
 * - "par type" mode ("questions" | "traduction" | "completer")
 * - "mixte" mode (fixed target distribution: 4 qcm, 2 vrai_faux, 2 completer, 2 traduction)
 *
 * @template {{ id: string; type?: string; axis?: string; module?: string; difficulty?: number }} T
 * @param {{
 *   bank: T[];
 *   allBank?: T[];
 *   mode?: SessionMode;
 *   srsState?: Record<string, any>;
 *   history?: any;
 *   now?: number;
 *   count?: number;
 *   moduleId?: string;
 *   seed?: string | number;
 * }} params
 * @returns {T[]}
 */
export function buildQuizSession({
  bank = [],
  allBank = bank,
  mode = 'mixte',
  srsState = {},
  history = [],
  now = Date.now(),
  count = 10,
  moduleId,
  seed = `session-${now}`,
}) {
  if (count <= 0) {
    return [];
  }

  const nowMs = typeof now === 'number' && Number.isFinite(now) ? now : Date.now();
  const seedStr = String(seed);
  const expandedBank = expandBankWithAllTypes(bank, allBank);
  const supported = filterSupportedQuestions(expandedBank);
  if (supported.length === 0) {
    return [];
  }

  const pickedIds = new Set();
  let sessionList = [];

  if (mode !== 'mixte') {
    const filteredPool = supported.filter((q) => matchesSessionMode(q.type, mode));
    if (mode === 'questions') {
      const qcmPool = filteredPool.filter((q) => q.type === 'qcm');
      const vfPool = filteredPool.filter((q) => q.type === 'vrai_faux');
      const vfTarget = Math.min(vfPool.length, Math.max(1, Math.floor(count * 0.3)));
      const vfPicked = drawFromPoolWithRotation({
        pool: vfPool,
        srsState,
        history,
        now: nowMs,
        count: vfTarget,
        moduleId,
        seed: `${seedStr}-vf`,
        alreadyPickedIds: pickedIds,
      });
      const qcmPicked = drawFromPoolWithRotation({
        pool: qcmPool,
        srsState,
        history,
        now: nowMs,
        count: Math.max(0, count - vfPicked.length),
        moduleId,
        seed: `${seedStr}-qcm`,
        alreadyPickedIds: pickedIds,
      });
      const combined = [...vfPicked, ...qcmPicked];
      if (combined.length < count) {
        const extra = drawFromPoolWithRotation({
          pool: filteredPool,
          srsState,
          history,
          now: nowMs,
          count: count - combined.length,
          moduleId,
          seed: `${seedStr}-extra`,
          alreadyPickedIds: pickedIds,
        });
        combined.push(...extra);
      }
      sessionList = shuffleWithRng(combined, createSeededRng(`${seedStr}-order`));
    } else {
      const picked = drawFromPoolWithRotation({
        pool: filteredPool,
        srsState,
        history,
        now: nowMs,
        count,
        moduleId,
        seed: `${seedStr}-${mode}`,
        alreadyPickedIds: pickedIds,
      });
      sessionList = shuffleWithRng(picked, createSeededRng(`${seedStr}-order`));
    }
  } else {
    // Mode "mixte" : répartition fixe (4 qcm, 2 vrai_faux, 2 completer, 2 traduction)
    const targetCount = Math.min(count, supported.length);
    const quotas =
      targetCount >= 10
        ? [
            ['qcm', MIXED_QUOTA.qcm],
            ['vrai_faux', MIXED_QUOTA.vrai_faux],
            ['completer', MIXED_QUOTA.completer],
            ['traduction', MIXED_QUOTA.traduction],
          ]
        : [
            ['qcm', Math.max(1, Math.round((targetCount * MIXED_QUOTA.qcm) / 10))],
            ['vrai_faux', targetCount >= 2 ? 1 : 0],
            ['completer', targetCount >= 4 ? 1 : 0],
            ['traduction', targetCount >= 5 ? 1 : 0],
          ];

    for (const [qType, typeQuota] of quotas) {
      if (sessionList.length >= targetCount || typeQuota <= 0) {
        continue;
      }
      const desired = Math.min(typeQuota, targetCount - sessionList.length);
      const typePool = supported.filter((q) => q.type === qType);
      const picked = drawFromPoolWithRotation({
        pool: typePool,
        srsState,
        history,
        now: nowMs,
        count: desired,
        moduleId,
        seed: `${seedStr}-mix-${qType}`,
        alreadyPickedIds: pickedIds,
      });
      sessionList.push(...picked);
    }

    if (sessionList.length < targetCount) {
      const remainingNeeded = targetCount - sessionList.length;
      const fill = drawFromPoolWithRotation({
        pool: supported,
        srsState,
        history,
        now: nowMs,
        count: remainingNeeded,
        moduleId,
        seed: `${seedStr}-mix-fill`,
        alreadyPickedIds: pickedIds,
      });
      sessionList.push(...fill);
    }

    sessionList = shuffleWithRng(sessionList, createSeededRng(`${seedStr}-mix-order`));
  }

  return ensureNoConsecutiveRepetition(sessionList);
}
