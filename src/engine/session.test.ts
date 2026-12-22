import test from 'node:test';
import assert from 'node:assert/strict';
import {validateEntry} from '../content/loader.js';
import {buildQuizSession} from './session.js';

test('legacy QCM entries keep their original question and choices without being overwritten', () => {
  const rawEn2Fr = {
    id: 'info-153-en2fr',
    track: 'informatique',
    axis: 'python',
    module: 'module-1',
    level: 'debutant',
    status: 'validated',
    type: 'qcm',
    question: 'Que signifie l’expression anglaise « loop » ?',
    choices: ['boucle', 'application', 'variable', 'opérateur'],
    answer_index: 0,
    explanation_fr: '« loop » = boucle.',
    englishTerm: 'loop',
    audioText: 'loop',
  };

  const rawFr2En = {
    id: 'info-153-fr2en',
    track: 'informatique',
    axis: 'python',
    module: 'module-1',
    level: 'debutant',
    status: 'validated',
    type: 'qcm',
    question: 'Comment dit-on « boucle » en anglais ?',
    choices: ['loop', 'deadlock', 'directory tree', 'file system'],
    answer_index: 0,
    explanation_fr: 'En anglais : « loop » (boucle).',
    englishTerm: 'loop',
    audioText: 'loop',
    hint: 'Structure qui répète un bloc d’instructions.',
  };

  const res1 = validateEntry(rawEn2Fr);
  const res2 = validateEntry(rawFr2En);

  assert.equal(res1.valid, true);
  assert.equal(res2.valid, true);
  if (res1.valid && res2.valid) {
    assert.equal(res1.incomplete, true);
    assert.equal(res1.legacyPlayable, true);
    assert.equal(res1.entry.isWordEntry, false);
    assert.equal(res2.entry.isWordEntry, false);
    assert.equal(res2.entry.term_fr, '');

    const session = buildQuizSession({
      bank: [res1.entry, res2.entry],
      mode: 'questions',
      count: 2,
      seed: 'legacy-check',
    });

    assert.equal(session.length, 2);
    const fr2en = session.find((q) => q.id === 'info-153-fr2en');
    assert.ok(fr2en);
    assert.equal(fr2en.question, 'Comment dit-on « boucle » en anglais ?');
    assert.deepEqual(fr2en.choices, ['loop', 'deadlock', 'directory tree', 'file system']);
  }
});

test('word entries generate en_fr and fr_en QCMs, completer, and traduction with same-field distractors', () => {
  const words = [
    {
      id: 'w-1',
      term_en: 'loop',
      term_fr: 'boucle',
      definition_en: 'A structure that repeats code.',
      example_en: 'Use a for loop to print each item.',
      example_fr: 'Utilise une boucle for pour afficher chaque élément.',
      field: 'informatique',
      theme: 'programmation',
      level: 'debutant',
      module: 'module-1',
      order: 1,
      status: 'validated',
    },
    {
      id: 'w-2',
      term_en: 'variable',
      term_fr: 'variable',
      definition_en: 'A named container for data.',
      example_en: 'Store the score in a variable.',
      example_fr: 'Stocke le score dans une variable.',
      field: 'informatique',
      theme: 'programmation',
      level: 'debutant',
      module: 'module-1',
      order: 2,
      status: 'validated',
    },
    {
      id: 'w-3',
      term_en: 'array',
      term_fr: 'tableau',
      definition_en: 'An ordered list of values.',
      example_en: 'Each element in the array has an index.',
      example_fr: 'Chaque élément du tableau a un index.',
      field: 'informatique',
      theme: 'programmation',
      level: 'debutant',
      module: 'module-1',
      order: 3,
      status: 'validated',
    },
    {
      id: 'w-4',
      term_en: 'bug',
      term_fr: 'bogue',
      definition_en: 'An error in a program.',
      example_en: 'We fixed the bug before release.',
      example_fr: 'Nous avons corrigé le bogue avant la sortie.',
      field: 'informatique',
      theme: 'programmation',
      level: 'debutant',
      module: 'module-1',
      order: 4,
      status: 'validated',
    },
  ];

  const foreignWord = {
    id: 'w-gen-1',
    term_en: 'schedule',
    term_fr: 'emploi du temps',
    definition_en: 'A plan of activities.',
    example_en: 'Check your schedule every morning.',
    example_fr: 'Vérifie ton emploi du temps chaque matin.',
    field: 'general',
    theme: 'quotidien',
    level: 'debutant',
    module: 'module-1',
    order: 1,
    status: 'validated',
  };

  const validatedInfo = words.map((w) => {
    const r = validateEntry(w);
    assert.equal(r.valid, true);
    assert.equal(r.incomplete, undefined);
    return (r as {valid: true; entry: any}).entry;
  });
  const validatedForeign = (validateEntry(foreignWord) as {valid: true; entry: any}).entry;

  const session = buildQuizSession({
    bank: validatedInfo,
    allBank: [...validatedInfo, validatedForeign],
    mode: 'mixte',
    count: 10,
    seed: 'word-check',
  });

  assert.equal(session.length, 10);

  // No consecutive word repeats
  for (let i = 1; i < session.length; i += 1) {
    assert.notEqual(
      session[i - 1].term_en.toLowerCase(),
      session[i].term_en.toLowerCase(),
    );
  }

  // QCM choices never leak foreign field words or duplicate choices
  for (const q of session) {
    if (q.type === 'qcm') {
      assert.equal(new Set(q.choices).size, q.choices.length);
      assert.ok(!q.choices.includes('schedule'));
      assert.ok(!q.choices.includes('emploi du temps'));
      assert.ok(q.choices.every((c: string) => !c.startsWith('Comment dit-on')));
      if (q.direction === 'en_fr') {
        assert.equal(q.audioText, q.term_en);
        assert.equal(q.exampleEn, q.example_en);
      }
    }
    if (q.type === 'completer') {
      assert.ok(q.sentence.includes('___'));
      assert.ok(!q.sentence.startsWith('Context for '));
    }
  }
});
