import {createSeededRng} from './draw.js';

/**
 * Extracts a numeric argument from either a variable map or a direct value.
 * @param {Record<string, unknown> | number | string} input
 * @param {string[]} preferredKeys
 * @returns {number}
 */
function extractNumber(input, preferredKeys) {
  if (typeof input === 'number' || typeof input === 'string') {
    return Number(input);
  }
  if (input && typeof input === 'object') {
    for (const key of preferredKeys) {
      if (Object.hasOwn(input, key)) {
        return Number(input[key]);
      }
    }
    const keys = Object.keys(input);
    if (keys.length > 0) {
      return Number(input[keys[0]]);
    }
  }
  return NaN;
}

/**
 * Extracts a string argument from either a variable map or a direct value.
 * @param {Record<string, unknown> | number | string} input
 * @param {string[]} preferredKeys
 * @returns {string}
 */
function extractString(input, preferredKeys) {
  if (typeof input === 'string' || typeof input === 'number') {
    return String(input);
  }
  if (input && typeof input === 'object') {
    for (const key of preferredKeys) {
      if (Object.hasOwn(input, key)) {
        return String(input[key]);
      }
    }
    const keys = Object.keys(input);
    if (keys.length > 0) {
      return String(input[keys[0]]);
    }
  }
  return '';
}

/**
 * Extracts a pair of numbers from a variable map or positional args.
 * @param {Record<string, unknown> | number | string} input
 * @param {number | string | undefined} secondArg
 * @returns {[number, number]}
 */
function extractPair(input, secondArg) {
  if (
    (typeof input === 'number' || typeof input === 'string') &&
    secondArg !== undefined
  ) {
    return [Number(input), Number(secondArg)];
  }
  if (input && typeof input === 'object') {
    if (Object.hasOwn(input, 'a') && Object.hasOwn(input, 'b')) {
      return [Number(input.a), Number(input.b)];
    }
    const values = Object.values(input);
    if (values.length >= 2) {
      return [Number(values[0]), Number(values[1])];
    }
  }
  return [NaN, NaN];
}

/**
 * Converts a non-negative integer to its base-2 representation.
 * @param {Record<string, unknown> | number | string} vars
 * @returns {string}
 */
export function decimalToBinary(vars) {
  const n = extractNumber(vars, ['n', 'value', 'x', 'a']);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error(`Invalid decimalToBinary input: ${String(n)}`);
  }
  return Math.trunc(n).toString(2);
}

/**
 * Converts a binary string (base 2) to its base-10 string representation.
 * @param {Record<string, unknown> | number | string} vars
 * @returns {string}
 */
export function binaryToDecimal(vars) {
  const raw = extractString(vars, ['b', 'bin', 'binary', 'n', 'value']).trim();
  if (!/^[01]+$/.test(raw)) {
    throw new Error(`Invalid binaryToDecimal input: "${raw}"`);
  }
  return String(parseInt(raw, 2));
}

/**
 * Computes the sum of all provided variable values.
 * @param {Record<string, unknown> | number | string} vars
 * @param {...(number | string)} rest
 * @returns {string}
 */
export function sum(vars, ...rest) {
  if (vars && typeof vars === 'object' && !Array.isArray(vars)) {
    const values = Object.values(vars);
    if (values.length === 0) {
      throw new Error('sum requires at least one numeric value');
    }
    let total = 0;
    for (const v of values) {
      const num = Number(v);
      if (!Number.isFinite(num)) {
        throw new Error(`Invalid sum operand: ${String(v)}`);
      }
      total += num;
    }
    return String(total);
  }

  const all = [vars, ...rest];
  let total = 0;
  for (const v of all) {
    const num = Number(v);
    if (!Number.isFinite(num)) {
      throw new Error(`Invalid sum operand: ${String(v)}`);
    }
    total += num;
  }
  return String(total);
}

/**
 * Computes 2^n for a non-negative integer exponent n.
 * @param {Record<string, unknown> | number | string} vars
 * @returns {string}
 */
export function powerOfTwo(vars) {
  const n = extractNumber(vars, ['n', 'exp', 'k', 'x', 'value']);
  if (!Number.isFinite(n) || n < 0 || n > 53) {
    throw new Error(`Invalid powerOfTwo exponent: ${String(n)}`);
  }
  return String(2 ** Math.trunc(n));
}

/**
 * Logical AND gate on two binary inputs (0 or 1).
 * @param {Record<string, unknown> | number | string} vars
 * @param {number | string} [bArg]
 * @returns {string}
 */
export function andGate(vars, bArg) {
  const [a, b] = extractPair(vars, bArg);
  if ((a !== 0 && a !== 1) || (b !== 0 && b !== 1)) {
    throw new Error(`Invalid andGate inputs: (${String(a)}, ${String(b)})`);
  }
  return a === 1 && b === 1 ? '1' : '0';
}

/**
 * Logical OR gate on two binary inputs (0 or 1).
 * @param {Record<string, unknown> | number | string} vars
 * @param {number | string} [bArg]
 * @returns {string}
 */
export function orGate(vars, bArg) {
  const [a, b] = extractPair(vars, bArg);
  if ((a !== 0 && a !== 1) || (b !== 0 && b !== 1)) {
    throw new Error(`Invalid orGate inputs: (${String(a)}, ${String(b)})`);
  }
  return a === 1 || b === 1 ? '1' : '0';
}

/**
 * Strict whitelist of named answer computation functions.
 * Never use eval or new Function.
 */
export const WHITELISTED_ANSWER_FNS = Object.freeze({
  decimalToBinary,
  binaryToDecimal,
  sum,
  powerOfTwo,
  andGate,
  orGate,
});

/**
 * Checks whether an answer function name is in the strict whitelist.
 * @param {string} fnName
 * @returns {boolean}
 */
export function isAllowedAnswerFn(fnName) {
  return typeof fnName === 'string' && Object.hasOwn(WHITELISTED_ANSWER_FNS, fnName);
}

/**
 * Executes a whitelisted named answer function on sampled variables.
 * @param {string} fnName
 * @param {Record<string, number | string>} vars
 * @returns {string}
 */
export function computeVariableAnswer(fnName, vars) {
  if (!isAllowedAnswerFn(fnName)) {
    throw new Error(`Answer function "${String(fnName)}" is not whitelisted`);
  }
  const fn = WHITELISTED_ANSWER_FNS[/** @type {keyof typeof WHITELISTED_ANSWER_FNS} */ (fnName)];
  return fn(vars);
}

/**
 * Samples concrete values for each variable spec using a PRNG.
 * @param {Record<string, { min: number; max: number; step?: number; format?: 'decimal' | 'binary' }>} variablesSpec
 * @param {() => number} [rng]
 * @returns {Record<string, number | string>}
 */
export function sampleVariables(variablesSpec, rng = Math.random) {
  /** @type {Record<string, number | string>} */
  const sampled = {};
  if (!variablesSpec || typeof variablesSpec !== 'object') {
    return sampled;
  }

  for (const key of Object.keys(variablesSpec)) {
    const spec = variablesSpec[key];
    if (!spec || typeof spec !== 'object') {
      continue;
    }
    const min = Math.ceil(Number(spec.min));
    const max = Math.floor(Number(spec.max));
    const step =
      typeof spec.step === 'number' && Number.isFinite(spec.step) && spec.step >= 1
        ? Math.floor(spec.step)
        : 1;
    const stepsCount = Math.max(1, Math.floor((max - min) / step) + 1);
    const offset = Math.min(stepsCount - 1, Math.floor(rng() * stepsCount));
    const rawValue = Math.min(max, min + offset * step);

    sampled[key] = spec.format === 'binary' ? rawValue.toString(2) : rawValue;
  }

  return sampled;
}

/**
 * Interpolates {varName} placeholders using sampled values.
 * @param {string} template
 * @param {Record<string, unknown>} values
 * @returns {string}
 */
export function renderTemplate(template, values) {
  if (typeof template !== 'string') {
    return '';
  }
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) => {
    if (values && Object.hasOwn(values, key)) {
      return String(values[key]);
    }
    return match;
  });
}

/**
 * Instantiates a variable question template into a concrete prompt, answer, and explanation.
 * @param {{
 *   id?: string;
 *   template?: string;
 *   prompt?: string;
 *   explanation?: string;
 *   variables: Record<string, { min: number; max: number; step?: number; format?: 'decimal' | 'binary' }>;
 *   answer_fn: string;
 * }} question
 * @param {(() => number) | string | number} [rngOrSeed]
 * @returns {{
 *   vars: Record<string, number | string>;
 *   prompt: string;
 *   answer: string;
 *   explanation: string;
 *   answerFn: string;
 * }}
 */
export function instantiateVariableQuestion(question, rngOrSeed) {
  const rng =
    typeof rngOrSeed === 'function'
      ? rngOrSeed
      : createSeededRng(rngOrSeed ?? question.id ?? 'variable-seed');
  const vars = sampleVariables(question.variables, rng);
  const answer = computeVariableAnswer(question.answer_fn, vars);
  const templateText = question.template || question.prompt || '';
  const prompt = renderTemplate(templateText, vars);
  const explanation = renderTemplate(question.explanation || '', {
    ...vars,
    answer,
  });

  return {
    vars,
    prompt,
    answer,
    explanation,
    answerFn: question.answer_fn,
  };
}
