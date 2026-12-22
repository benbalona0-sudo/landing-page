import test from 'node:test';
import assert from 'node:assert/strict';
import {APP_CONFIG} from './appConfig';
import {
  buildPaywallWording,
  countLearnedGeneralWords,
  getFieldPreviewTerms,
  getFieldWordsCount,
  getFreeVsPlusComparison,
  getLowestDailyPriceFcfa,
  getPendingPayment,
  getPlanDailyPriceFcfa,
  getPlanSavingsPercent,
  getWeeklyPriceLabel,
  shouldShowLessonResultPaywall,
} from './paywall';
import type {SrsItem} from '../engine/srs.js';
import type {PaymentRequestRecord} from '../services/subscriptionService';

test('computes daily prices, savings percent, and weekly price label directly from APP_CONFIG.plans', () => {
  const [hebdo, mensuel, semestriel] = APP_CONFIG.plans;
  assert.equal(getPlanDailyPriceFcfa(hebdo), Math.round(300 / 7));
  assert.equal(getPlanDailyPriceFcfa(mensuel), Math.round(1000 / 30));
  assert.equal(getPlanDailyPriceFcfa(semestriel), Math.round(4500 / 180));
  assert.equal(getPlanSavingsPercent(hebdo), 0);
  assert.equal(getPlanSavingsPercent(mensuel), 22);
  assert.equal(getPlanSavingsPercent(semestriel), 42);
  assert.equal(getLowestDailyPriceFcfa(), 25);
  assert.equal(getWeeklyPriceLabel(), '300 F / semaine');
});

test('getFieldPreviewTerms returns real unique preview terms from bundled MODULE_PREVIEWS', () => {
  const terms = getFieldPreviewTerms('informatique', 5);
  assert.equal(terms.length, 5);
  assert.equal(new Set(terms.map((t) => t.toLowerCase())).size, 5);
  assert.equal(terms[0], 'hardware');
});

test('countLearnedGeneralWords counts unique learned general words only', () => {
  const empty: Record<string, SrsItem> = {};
  assert.equal(countLearnedGeneralWords(empty), 0);

  const items: Record<string, SrsItem> = {
    // Same word (en-001) answered via 2 exercise types -> counts as 1 word
    'en-001-en2fr': {questionId: 'en-001-en2fr', box: 2, dueAt: 0, correctCount: 1, wrongCount: 0},
    'en-001-fr2en': {questionId: 'en-001-fr2en', box: 2, dueAt: 0, correctCount: 1, wrongCount: 0},
    // Different word (en-002) answered correctly -> counts as 2nd word
    'en-002-en2fr': {questionId: 'en-002-en2fr', box: 2, dueAt: 0, correctCount: 1, wrongCount: 0},
    // Answered wrongly only (box 1, correctCount 0) -> not learned yet
    'en-003-en2fr': {questionId: 'en-003-en2fr', box: 1, dueAt: 0, correctCount: 0, wrongCount: 1},
    // Informatique word -> excluded from general count
    'info-001-en2fr': {questionId: 'info-001-en2fr', box: 3, dueAt: 0, correctCount: 2, wrongCount: 0},
  };

  assert.equal(countLearnedGeneralWords(items), 2);

  const withQuestions = [
    {id: 'en-001-en2fr', field: 'general', term_en: 'deadline'},
    {id: 'en-001-fr2en', field: 'general', term_en: 'deadline'},
    {id: 'en-002-en2fr', field: 'general', term_en: 'schedule'},
    {id: 'info-001-en2fr', field: 'informatique', term_en: 'computer'},
  ];
  assert.equal(countLearnedGeneralWords(items, withQuestions), 2);
});

test('getFieldWordsCount returns 280 real informatique words offline from bundled previews', () => {
  assert.equal(getFieldWordsCount('informatique'), 280);
  assert.equal(getFieldWordsCount('anglais-general'), 280);
});

test('buildPaywallWording builds honest dynamic copy from real numbers', () => {
  const wording = buildPaywallWording({
    generalWordsLearned: 12,
    fieldWordsAvailable: 280,
    dailyPriceFcfa: 25,
    trackId: 'informatique',
    trialEnded: false,
  });

  assert.equal(wording.headline, 'Passe à Lumo Plus');
  assert.equal(
    wording.body,
    'Tu as appris 12 mots d’anglais général. 280 mots de ta filière t’attendent.',
  );
  assert.equal(wording.priceLine, 'Dès 25 F / jour avec Lumo Plus.');

  const zeroWording = buildPaywallWording({
    generalWordsLearned: 0,
    fieldWordsAvailable: 280,
    dailyPriceFcfa: 25,
    trackId: 'anglais-general',
    trialEnded: true,
  });
  assert.equal(zeroWording.headline, 'Ton accès Lumo Plus est terminé');
  assert.match(zeroWording.body, /0 mot d’anglais général/);
  assert.match(zeroWording.body, /280 mots de la filière Informatique/);
});

test('getFreeVsPlusComparison reflects APP_CONFIG freeLimits and field words', () => {
  const cmp = getFreeVsPlusComparison({fieldWordsAvailable: 280, dailyPriceFcfa: 25});
  assert.equal(cmp.free.title, 'Gratuit');
  assert.equal(cmp.plus.title, 'Lumo Plus');
  assert.match(cmp.free.items[0], /5 modules d’anglais général \(10 mots chacun\)/);
  assert.match(cmp.plus.items[0], /280 mots/);
  assert.match(cmp.plus.price, /25 F \/ jour/);
});

test('shouldShowLessonResultPaywall enforces once-per-day cap and pending/plus suppression', () => {
  assert.equal(
    shouldShowLessonResultPaywall({
      plusActive: false,
      hasPendingPayment: false,
      lastShownDate: null,
      todayIso: '2026-12-22',
    }),
    true,
  );
  assert.equal(
    shouldShowLessonResultPaywall({
      plusActive: false,
      hasPendingPayment: false,
      lastShownDate: '2026-12-22',
      todayIso: '2026-12-22',
    }),
    false,
  );
  assert.equal(
    shouldShowLessonResultPaywall({
      plusActive: false,
      hasPendingPayment: false,
      lastShownDate: '2026-12-21',
      todayIso: '2026-12-22',
    }),
    true,
  );
  assert.equal(
    shouldShowLessonResultPaywall({
      plusActive: false,
      hasPendingPayment: true,
      lastShownDate: null,
      todayIso: '2026-12-22',
    }),
    false,
  );
  assert.equal(
    shouldShowLessonResultPaywall({
      plusActive: true,
      hasPendingPayment: false,
      lastShownDate: null,
      todayIso: '2026-12-22',
    }),
    false,
  );
});

test('getPendingPayment returns pending payment only', () => {
  const base: Omit<PaymentRequestRecord, 'id' | 'status'> = {
    plan: 'mensuel',
    montant: 1000,
    operateur: 'MTN MoMo',
    telephone_payeur: '0197000000',
    reference_transaction: 'TX-1',
    provider: 'manuel',
    created_at: '2026-12-22T00:00:00Z',
    confirmed_at: null,
  };
  assert.equal(
    getPendingPayment([{...base, id: '1', status: 'rejeté'}]),
    null,
  );
  const pending = getPendingPayment([
    {...base, id: '1', status: 'confirmé'},
    {...base, id: '2', status: 'en_attente'},
  ]);
  assert.equal(pending?.id, '2');
});
