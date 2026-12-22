import {isTypedAnswerCorrect, normalizeTypedAnswer} from './answers.js';
import {createSeededRng, drawQuestions} from './draw.js';
import {
  applyLessonResult,
  calculateLessonXp,
  calculateLevel,
  updateStreakOnLessonComplete,
} from './scoring.js';
import {DAY_MS, getIntervalDays, isDue, updateAfterAnswer} from './srs.js';
import {instantiateVariableQuestion} from './variables.js';

/**
 * @typedef {Object} EngineTestResult
 * @property {string} id
 * @property {string} name
 * @property {boolean} passed
 * @property {string} details
 */

function makeTestBank() {
  return Array.from({length: 10}, (_, index) => ({
    id: `q-${index + 1}`,
    axis: 'culture',
    module: 'module-1',
    difficulty: (index % 3) + 1,
  }));
}

function testSeedDeterminism() {
  const bank = makeTestBank();
  const now = new Date(2026, 5, 10, 12, 0, 0).getTime();
  const drawA = drawQuestions({
    bank,
    srsState: {},
    history: [],
    now,
    count: 5,
    moduleId: 'module-1',
    seed: 'seed-lumo-42',
  }).map((q) => q.id);

  const drawB = drawQuestions({
    bank,
    srsState: {},
    history: [],
    now,
    count: 5,
    moduleId: 'module-1',
    seed: 'seed-lumo-42',
  }).map((q) => q.id);

  const sameOrder =
    drawA.length === 5 && drawA.every((id, index) => id === drawB[index]);

  return {
    id: 'determinism',
    name: 'Déterminisme avec graine (seed)',
    passed: sameOrder,
    details: sameOrder
      ? `Ordre identique : ${drawA.join(', ')}`
      : `Divergence : [${drawA.join(', ')}] vs [${drawB.join(', ')}]`,
  };
}

function testDueFirstOrdering() {
  const now = new Date(2026, 5, 10, 12, 0, 0).getTime();
  const bank = makeTestBank().slice(0, 6); // q-1 .. q-6
  const srsState = {
    'q-5': {box: 1, dueAt: now - 1000, dueNextSession: true},
    'q-6': {box: 2, dueAt: now - DAY_MS},
  };

  const drawn = drawQuestions({
    bank,
    srsState,
    history: [],
    now,
    count: 4,
    moduleId: 'module-1',
    seed: 99,
  }).map((q) => q.id);

  const firstTwoAreDue =
    drawn.length === 4 &&
    new Set(drawn.slice(0, 2)).has('q-5') &&
    new Set(drawn.slice(0, 2)).has('q-6');
  const nextTwoAreNew =
    firstTwoAreDue &&
    drawn.slice(2).every((id) => id !== 'q-5' && id !== 'q-6');

  const passed = firstTwoAreDue && nextTwoAreNew;
  return {
    id: 'due-first',
    name: 'Priorité aux questions dues puis nouvelles',
    passed,
    details: `Tirage : ${drawn.join(', ')}`,
  };
}

function testNoRepeatRecent() {
  const now = new Date(2026, 5, 10, 12, 0, 0).getTime();
  // Create 45 questions: q-1..q-40 in last 40, q-41 answered 2h ago (<24h), q-42..q-45 eligible
  const bank = Array.from({length: 45}, (_, i) => ({
    id: `q-${i + 1}`,
    axis: 'python',
    module: 'module-1',
    difficulty: 1,
  }));

  // 41 entries: q-41 is oldest by index (2h ago -> within 24h), plus q-2..q-41 (40 entries) -> wait:
  // Put q-41 at index 0 (48h ago? No, 2h ago so <24h), plus q-1..q-40 at 48h ago (last 40 entries!)
  const history = [
    {questionId: 'q-41', answeredAt: now - 2 * 60 * 60 * 1000}, // inside 24h window
    ...Array.from({length: 40}, (_, i) => ({
      questionId: `q-${i + 1}`,
      answeredAt: now - 48 * 60 * 60 * 1000, // older than 24h, but in last 40
    })),
  ];

  // Mark q-1 as due -> it MUST still be returned because of "unless it is due"
  const srsState = {
    'q-1': {box: 1, dueAt: now, dueNextSession: true},
  };

  const drawn = drawQuestions({
    bank,
    srsState,
    history,
    now,
    count: 5,
    moduleId: 'module-1',
    seed: 7,
  }).map((q) => q.id);

  const hasDueQ1 = drawn[0] === 'q-1';
  const excludedRecent40 = drawn.slice(1).every((id) => {
    const num = Number(id.replace('q-', ''));
    return num >= 42 && num <= 45;
  });
  const noQ41Within24h = !drawn.includes('q-41');
  const passed = drawn.length === 5 && hasDueQ1 && excludedRecent40 && noQ41Within24h;

  return {
    id: 'no-repeat-recent',
    name: 'Exclusion des 40 dernières et 24 h (sauf si due)',
    passed,
    details: `Tirage : ${drawn.join(', ')}`,
  };
}

function testSrsBoxTransitions() {
  const now = new Date(2026, 5, 10, 12, 0, 0).getTime();
  const intervals = [1, 2, 3, 4, 5].map((b) => getIntervalDays(b));
  const intervalsMatch =
    intervals[0] === 0 &&
    intervals[1] === 1 &&
    intervals[2] === 3 &&
    intervals[3] === 7 &&
    intervals[4] === 21;

  let item = updateAfterAnswer(null, true, now); // box 1 -> 2 (1j)
  const b2Ok = item.box === 2 && item.dueAt === now + 1 * DAY_MS && !isDue(item, now);

  item = updateAfterAnswer(item, true, now); // 2 -> 3 (3j)
  const b3Ok = item.box === 3 && item.dueAt === now + 3 * DAY_MS;

  item = updateAfterAnswer(item, true, now); // 3 -> 4 (7j)
  const b4Ok = item.box === 4 && item.dueAt === now + 7 * DAY_MS;

  item = updateAfterAnswer(item, true, now); // 4 -> 5 (21j)
  const b5Ok = item.box === 5 && item.dueAt === now + 21 * DAY_MS;

  item = updateAfterAnswer(item, true, now); // capped at 5
  const b5CapOk = item.box === 5;

  item = updateAfterAnswer(item, false, now); // wrong -> box 1 + due immediately
  const resetOk = item.box === 1 && isDue(item, now) && item.dueNextSession === true;

  const passed = intervalsMatch && b2Ok && b3Ok && b4Ok && b5Ok && b5CapOk && resetOk;
  return {
    id: 'srs-boxes',
    name: 'Transitions des 5 boîtes SRS',
    passed,
    details: `Intervalles (j) : ${intervals.join('/')} · Retour boîte ${item.box}, due=${String(isDue(item, now))}`,
  };
}

function testStreakSimulation() {
  const day1Morning = new Date(2026, 5, 1, 9, 0, 0).getTime();
  const day1Evening = new Date(2026, 5, 1, 19, 0, 0).getTime();
  const day2 = new Date(2026, 5, 2, 10, 0, 0).getTime();
  const rollback = new Date(2026, 5, 1, 15, 0, 0).getTime(); // before day2
  const day3 = new Date(2026, 5, 3, 10, 0, 0).getTime();
  const day5 = new Date(2026, 5, 5, 10, 0, 0).getTime(); // missed day 4

  let state = updateStreakOnLessonComplete(
    {streak: 0, lastLessonDate: null, lastSeenAt: null},
    day1Morning,
  );
  const d1Ok = state.streak === 1;

  state = updateStreakOnLessonComplete(state, day1Evening); // same day
  const sameDayOk = state.streak === 1;

  state = updateStreakOnLessonComplete(state, day2); // consecutive day
  const d2Ok = state.streak === 2;

  const rollbackRes = updateStreakOnLessonComplete(state, rollback); // clock rollback
  const rollbackOk =
    rollbackRes.clockRollback === true &&
    rollbackRes.streak === 2 &&
    rollbackRes.lastSeenAt === day2;

  state = updateStreakOnLessonComplete(rollbackRes, day3); // consecutive day 3
  const d3Ok = state.streak === 3;

  state = updateStreakOnLessonComplete(state, day5); // missed day 4 -> reset to 1
  const resetOk = state.streak === 1;

  const passed = d1Ok && sameDayOk && d2Ok && rollbackOk && d3Ok && resetOk;
  return {
    id: 'streak-days',
    name: 'Série sur plusieurs jours + protection horloge',
    passed,
    details: `J1=${d1Ok}, mêmeJour=${sameDayOk}, J2=${d2Ok}, antiRetourHorloge=${rollbackOk}, J3=${d3Ok}, J5aprèsOubli=${resetOk}`,
  };
}

function testLevelCalculation() {
  const xpFromLesson = calculateLessonXp({correctCount: 4, completed: true}); // 4*10 + 10 = 50
  const l0 = calculateLevel(0);
  const l99 = calculateLevel(99);
  const l100 = calculateLevel(100);
  const l250 = calculateLevel(250);
  const applied = applyLessonResult(
    {totalXP: 50, streak: 0, lastLessonDate: null, lastSeenAt: null},
    {correctCount: 4, completed: true, now: new Date(2026, 5, 1, 12, 0, 0).getTime()},
  );

  const passed =
    xpFromLesson === 50 &&
    l0 === 1 &&
    l99 === 1 &&
    l100 === 2 &&
    l250 === 3 &&
    applied.totalXP === 100 &&
    applied.level === 2;

  return {
    id: 'level-xp',
    name: 'Calcul XP et niveau',
    passed,
    details: `Leçon(4 justes)=${xpFromLesson} XP · 0->Niv.${l0}, 100->Niv.${l100}, 250->Niv.${l250}`,
  };
}

function verifyVariableIndependently(fnName, vars, computedAnswer) {
  if (typeof computedAnswer !== 'string' || computedAnswer.length === 0) {
    return false;
  }

  if (fnName === 'decimalToBinary') {
    const raw = vars.n ?? vars.value ?? vars.x ?? vars.a ?? Object.values(vars)[0];
    const n = Math.trunc(Number(raw));
    if (!/^[01]+$/.test(computedAnswer)) {
      return false;
    }
    let decoded = 0;
    for (let i = 0; i < computedAnswer.length; i += 1) {
      decoded = decoded * 2 + (computedAnswer[i] === '1' ? 1 : 0);
    }
    return decoded === n && (computedAnswer === '0' || !computedAnswer.startsWith('0'));
  }

  if (fnName === 'binaryToDecimal') {
    const raw = String(
      vars.b ?? vars.bin ?? vars.binary ?? vars.n ?? vars.value ?? Object.values(vars)[0],
    ).trim();
    if (!/^[01]+$/.test(raw) || !/^\d+$/.test(computedAnswer)) {
      return false;
    }
    let expected = 0;
    for (let i = 0; i < raw.length; i += 1) {
      expected = expected * 2 + (raw[i] === '1' ? 1 : 0);
    }
    return String(expected) === computedAnswer;
  }

  if (fnName === 'sum') {
    let total = 0;
    for (const value of Object.values(vars)) {
      total += Number(value);
    }
    return String(total) === computedAnswer;
  }

  if (fnName === 'powerOfTwo') {
    const raw = vars.n ?? vars.exp ?? vars.k ?? vars.x ?? vars.value ?? Object.values(vars)[0];
    const exp = Math.trunc(Number(raw));
    let product = 1;
    for (let i = 0; i < exp; i += 1) {
      product *= 2;
    }
    return String(product) === computedAnswer;
  }

  if (fnName === 'andGate') {
    const values = Object.values(vars);
    const a = Number(vars.a ?? values[0]);
    const b = Number(vars.b ?? values[1]);
    return computedAnswer === (a === 1 && b === 1 ? '1' : '0');
  }

  if (fnName === 'orGate') {
    const values = Object.values(vars);
    const a = Number(vars.a ?? values[0]);
    const b = Number(vars.b ?? values[1]);
    return computedAnswer === (a === 1 || b === 1 ? '1' : '0');
  }

  return false;
}

/**
 * Verifies a single variable template over `draws` (default 500) independent samples.
 * @param {{
 *   id: string;
 *   template?: string;
 *   prompt?: string;
 *   variables: Record<string, { min: number; max: number; step?: number; format?: 'decimal' | 'binary' }>;
 *   answer_fn: string;
 * }} templateQuestion
 * @param {number} [draws]
 * @returns {EngineTestResult}
 */
export function testSingleVariableTemplate(templateQuestion, draws = 500) {
  const rng = createSeededRng(`var-test-${templateQuestion.id}`);
  let verifiedCount = 0;
  let failureReason = '';

  for (let i = 0; i < draws; i += 1) {
    try {
      const instance = instantiateVariableQuestion(templateQuestion, rng);
      const specEntries = Object.entries(templateQuestion.variables || {});
      let rangeOk = true;
      for (const [key, spec] of specEntries) {
        const rawVal = instance.vars[key];
        const numericVal =
          spec.format === 'binary' ? parseInt(String(rawVal), 2) : Number(rawVal);
        if (!Number.isFinite(numericVal) || numericVal < spec.min || numericVal > spec.max) {
          rangeOk = false;
          failureReason = `Tirage ${i + 1} hors plage pour ${key}=${String(rawVal)}`;
          break;
        }
      }
      if (!rangeOk) break;

      const independentOk = verifyVariableIndependently(
        templateQuestion.answer_fn,
        instance.vars,
        instance.answer,
      );
      if (!independentOk) {
        failureReason = `Tirage ${i + 1} invalide (${JSON.stringify(instance.vars)} -> "${instance.answer}")`;
        break;
      }
      verifiedCount += 1;
    } catch (err) {
      failureReason = err instanceof Error ? err.message : 'Erreur inattendue';
      break;
    }
  }

  const passed = verifiedCount === draws;
  const label = templateQuestion.template || templateQuestion.prompt || templateQuestion.id;
  return {
    id: `var-tpl-${templateQuestion.id}`,
    name: `${templateQuestion.id} (${templateQuestion.answer_fn})`,
    passed,
    details: passed
      ? `${verifiedCount} / ${draws} tirages vérifiés indépendamment · « ${label} »`
      : `Échec après ${verifiedCount} / ${draws} : ${failureReason}`,
  };
}

/**
 * Runs 500-draw independent verification tests for every provided variable template.
 * @param {Array<any>} templates
 * @returns {EngineTestResult[]}
 */
export function runVariableTemplateTests(templates) {
  if (!Array.isArray(templates) || templates.length === 0) {
    return [];
  }
  return templates
    .filter((q) => q && q.type === 'variable' && q.variables && q.answer_fn)
    .map((tpl) => testSingleVariableTemplate(tpl, 500));
}

function testWhitelistedVariableFunctions500() {
  const specs = [
    {
      id: 'fn-decimalToBinary',
      template: 'Convertis {n} en binaire',
      variables: {n: {min: 0, max: 255}},
      answer_fn: 'decimalToBinary',
    },
    {
      id: 'fn-binaryToDecimal',
      template: 'Convertis {b} en décimal',
      variables: {b: {min: 0, max: 255, format: /** @type {const} */ ('binary')}},
      answer_fn: 'binaryToDecimal',
    },
    {
      id: 'fn-sum',
      template: '{a} + {b}',
      variables: {a: {min: 0, max: 500}, b: {min: 0, max: 500}},
      answer_fn: 'sum',
    },
    {
      id: 'fn-powerOfTwo',
      template: '2^{n}',
      variables: {n: {min: 0, max: 16}},
      answer_fn: 'powerOfTwo',
    },
    {
      id: 'fn-andGate',
      template: '{a} ET {b}',
      variables: {a: {min: 0, max: 1}, b: {min: 0, max: 1}},
      answer_fn: 'andGate',
    },
    {
      id: 'fn-orGate',
      template: '{a} OU {b}',
      variables: {a: {min: 0, max: 1}, b: {min: 0, max: 1}},
      answer_fn: 'orGate',
    },
  ];

  const results = specs.map((spec) => testSingleVariableTemplate(spec, 500));
  const passedCount = results.filter((r) => r.passed).length;
  const passed = passedCount === results.length;

  return {
    id: 'variable-fns-500',
    name: '6 fonctions variables (500 tirages chacune)',
    passed,
    details: passed
      ? '6 / 6 fonctions vérifiées sur 500 tirages indépendants (3 000 vérifications)'
      : results
          .filter((r) => !r.passed)
          .map((r) => r.details)
          .join(' | '),
  };
}

function testTypedAnswerNormalization() {
  const c1 = normalizeTypedAnswer('  PyThOn  ') === 'python';
  const c2 = isTypedAnswerCorrect('  001010 ', '1010', {mode: 'binary'});
  const c3 = isTypedAnswerCorrect('00042', 42, {mode: 'number'});
  const c4 = isTypedAnswerCorrect('000', '0', {mode: 'binary'});
  const c5 = !isTypedAnswerCorrect('001011', '1010', {mode: 'binary'});
  const c6 = isTypedAnswerCorrect('  HTML ', 'html');
  const passed = c1 && c2 && c3 && c4 && c5 && c6;

  return {
    id: 'typed-normalization',
    name: 'Normalisation des réponses saisies',
    passed,
    details: `casse=${c1}, zérosBinaire=${c2}, zérosNombre=${c3}, zéroSeul=${c4}, rejetFaux=${c5}`,
  };
}

/**
 * Runs all pure learning engine self-tests.
 * @returns {EngineTestResult[]}
 */
export function runEngineTests() {
  return [
    testSeedDeterminism(),
    testDueFirstOrdering(),
    testNoRepeatRecent(),
    testSrsBoxTransitions(),
    testStreakSimulation(),
    testLevelCalculation(),
    testTypedAnswerNormalization(),
    testWhitelistedVariableFunctions500(),
  ];
}
