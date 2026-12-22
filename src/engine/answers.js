import {createSeededRng} from './draw.js';

/**
 * Strips leading zeros from numeric or binary strings while preserving "0".
 * @param {string} str
 * @returns {string}
 */
function stripLeadingZeros(str) {
  if (/^[+-]?[0-9]+$/.test(str)) {
    const isNegative = str.startsWith('-');
    const digits = str.replace(/^[+-]/, '');
    const stripped = digits.replace(/^0+(?=\d)/, '');
    if (stripped === '0') {
      return '0';
    }
    return isNegative ? `-${stripped}` : stripped;
  }

  if (/^[+-]?[0-9]+\.[0-9]+$/.test(str)) {
    const isNegative = str.startsWith('-');
    const unsigned = str.replace(/^[+-]/, '');
    const dotIdx = unsigned.indexOf('.');
    const intPart = unsigned.slice(0, dotIdx).replace(/^0+(?=\d)/, '');
    const fracPart = unsigned.slice(dotIdx);
    const combined = `${intPart}${fracPart}`;
    return isNegative ? `-${combined}` : combined;
  }

  return str;
}

/**
 * Normalizes a typed answer:
 * - trims outer whitespace and collapses repeated spaces
 * - lowercases (ignores case)
 * - for numbers and binary strings, ignores leading zeros
 *
 * @param {unknown} raw
 * @param {{ mode?: 'auto' | 'text' | 'number' | 'binary' }} [options]
 * @returns {string}
 */
export function normalizeTypedAnswer(raw, options = {}) {
  const mode = options.mode ?? 'auto';
  const base = String(raw ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

  if (base.length === 0) {
    return '';
  }

  if (mode === 'text') {
    return base;
  }

  if (mode === 'binary') {
    const withoutPrefix = base.startsWith('0b') && /^0b[01]+$/.test(base)
      ? base.slice(2)
      : base;
    return stripLeadingZeros(withoutPrefix);
  }

  if (mode === 'number' || /^[+-]?[0-9]+(\.[0-9]+)?$/.test(base)) {
    return stripLeadingZeros(base);
  }

  return base;
}

/**
 * Compares a user's typed answer against the expected answer(s).
 * @param {unknown} userInput
 * @param {string | number | Array<string | number>} expected
 * @param {{ mode?: 'auto' | 'text' | 'number' | 'binary' }} [options]
 * @returns {boolean}
 */
export function isTypedAnswerCorrect(userInput, expected, options = {}) {
  const normalizedInput = normalizeTypedAnswer(userInput, options);
  if (normalizedInput.length === 0) {
    return false;
  }

  const candidates = Array.isArray(expected) ? expected : [expected];
  return candidates.some((candidate) => {
    const normalizedExpected = normalizeTypedAnswer(candidate, options);
    return normalizedExpected.length > 0 && normalizedInput === normalizedExpected;
  });
}

/**
 * Normalizes a free-text quiz answer (for "traduction" and "completer"):
 * - lowercases
 * - strips diacritics / accents (NFD)
 * - strips leading and trailing punctuation
 * - trims and collapses repeated whitespace
 *
 * @param {unknown} raw
 * @returns {string}
 */
export function normalizeQuizAnswer(raw) {
  const str = String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^[.,!?;:…"'«»()[\]\s]+/, '')
    .replace(/[.,!?;:…"'«»()[\]\s]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return str;
}

/**
 * Checks whether a student answer matches any entry in accepted_answers
 * after quiz text normalization (case, accents, spaces, final punctuation ignored).
 *
 * @param {unknown} userInput
 * @param {string[]} acceptedAnswers
 * @returns {boolean}
 */
export function isAcceptedAnswer(userInput, acceptedAnswers) {
  const normalizedInput = normalizeQuizAnswer(userInput);
  if (normalizedInput.length === 0 || !Array.isArray(acceptedAnswers)) {
    return false;
  }

  return acceptedAnswers.some((candidate) => {
    const normalizedExpected = normalizeQuizAnswer(candidate);
    return normalizedExpected.length > 0 && normalizedInput === normalizedExpected;
  });
}

/**
 * Resolves the target ordered string sequence for an ordering question.
 * Supports `answer` expressed as string[] or index number[].
 * @param {{ choices?: string[]; pieces?: string[]; answer?: unknown }} question
 * @returns {string[]}
 */
export function resolveOrderingAnswer(question) {
  const pool = Array.isArray(question.pieces) && question.pieces.length > 0
    ? question.pieces
    : Array.isArray(question.choices)
      ? question.choices
      : [];

  if (!Array.isArray(question.answer)) {
    return pool.slice();
  }

  if (question.answer.every((item) => typeof item === 'number')) {
    return question.answer.map((idx) => pool[idx]).filter((v) => typeof v === 'string');
  }

  return question.answer.map((item) => String(item));
}

/**
 * Checks whether a user-supplied ordering matches the expected sequence.
 * @param {string[]} userSequence
 * @param {string[]} expectedSequence
 * @returns {boolean}
 */
export function isOrderingAnswerCorrect(userSequence, expectedSequence) {
  if (
    !Array.isArray(userSequence) ||
    !Array.isArray(expectedSequence) ||
    userSequence.length === 0 ||
    userSequence.length !== expectedSequence.length
  ) {
    return false;
  }
  return expectedSequence.every((piece, index) => userSequence[index] === piece);
}

/**
 * Deterministically shuffles ordering pieces, avoiding starting in the already-solved
 * order whenever there are at least 2 distinct pieces.
 * @param {string[]} pieces
 * @param {string[]} expectedOrder
 * @param {string | number} seed
 * @returns {string[]}
 */
export function shuffleOrderingPieces(pieces, expectedOrder, seed) {
  const list = pieces.slice();
  if (list.length < 2) {
    return list;
  }

  const rng = createSeededRng(seed);
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }

  const allSame = list.every((item) => item === list[0]);
  if (!allSame && isOrderingAnswerCorrect(list, expectedOrder)) {
    const firstDiff = list.findIndex((item) => item !== list[0]);
    if (firstDiff > 0) {
      const tmp = list[0];
      list[0] = list[firstDiff];
      list[firstDiff] = tmp;
    }
  }

  return list;
}
