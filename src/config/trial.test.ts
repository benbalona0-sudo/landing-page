import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTrialRecapLine,
  countWordsSeenDuringTrial,
  getTrialCountdown,
  getTrialWindowMs,
  isActiveTrial,
  isTrialEligible,
  isTrialEnded,
} from './trial';
import type {SubscriptionSnapshot} from '../services/subscriptionService';

const FREE_SUBSCRIPTION: SubscriptionSnapshot = {
  plan: 'gratuit',
  status: 'gratuit',
  expiresAt: null,
  isActive: false,
  verifiedAt: null,
  fromGraceCache: false,
};

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

test('isTrialEligible requires 2 finished lessons and no prior/active/pending subscription', () => {
  assert.equal(
    isTrialEligible({
      lessonsDone: 1,
      subscription: FREE_SUBSCRIPTION,
      hasConfirmedPayment: false,
      hasPendingPayment: false,
    }),
    false,
  );

  assert.equal(
    isTrialEligible({
      lessonsDone: 2,
      subscription: FREE_SUBSCRIPTION,
      hasConfirmedPayment: false,
      hasPendingPayment: false,
    }),
    true,
  );

  assert.equal(
    isTrialEligible({
      lessonsDone: 3,
      subscription: FREE_SUBSCRIPTION,
      hasConfirmedPayment: true,
      hasPendingPayment: false,
    }),
    false,
  );

  assert.equal(
    isTrialEligible({
      lessonsDone: 3,
      subscription: FREE_SUBSCRIPTION,
      hasConfirmedPayment: false,
      hasPendingPayment: true,
    }),
    false,
  );

  const expiredSub: SubscriptionSnapshot = {
    plan: 'essai',
    status: 'expiré',
    expiresAt: '2026-12-01T00:00:00Z',
    isActive: false,
    verifiedAt: null,
    fromGraceCache: false,
  };
  assert.equal(
    isTrialEligible({
      lessonsDone: 5,
      subscription: expiredSub,
      hasConfirmedPayment: false,
      hasPendingPayment: false,
    }),
    false,
  );
  assert.equal(isTrialEnded(expiredSub), true);
  assert.equal(isActiveTrial(expiredSub), false);
});

test('getTrialCountdown computes real days/hours and last-day reminder state', () => {
  const now = Date.parse('2026-12-22T12:00:00Z');

  const twoDaysLeft = getTrialCountdown(new Date(now + 1.8 * DAY_MS).toISOString(), now);
  assert.equal(twoDaysLeft.active, true);
  assert.equal(twoDaysLeft.isLastDay, false);
  assert.equal(twoDaysLeft.daysLeft, 2);
  assert.equal(twoDaysLeft.label, 'Il te reste 2 jours d’essai');

  const lastDay = getTrialCountdown(new Date(now + 6 * HOUR_MS).toISOString(), now);
  assert.equal(lastDay.active, true);
  assert.equal(lastDay.isLastDay, true);
  assert.equal(lastDay.hoursLeft, 6);
  assert.equal(lastDay.label, 'Dernier jour d’essai (6 h restantes)');

  const expired = getTrialCountdown(new Date(now - HOUR_MS).toISOString(), now);
  assert.equal(expired.active, false);
  assert.equal(expired.expired, true);
  assert.equal(expired.label, 'Ton essai gratuit est terminé');
});

test('countWordsSeenDuringTrial deduplicates variants and respects the trial window', () => {
  const startMs = Date.parse('2026-12-19T12:00:00Z');
  const expiresAtIso = '2026-12-22T12:00:00Z';
  const windowMs = getTrialWindowMs({expiresAtIso, startedAtMs: startMs, trialDays: 3});

  const history = [
    // Before trial -> excluded
    {questionId: 'en-001-en2fr', answeredAt: startMs - 1000},
    // Inside trial: same word info-036 in 2 modes -> 1 word
    {questionId: 'info-036-en2fr', answeredAt: startMs + HOUR_MS},
    {questionId: 'info-036-typed', answeredAt: startMs + 2 * HOUR_MS},
    // Inside trial: 2nd word
    {questionId: 'info-037-fr2en', answeredAt: startMs + DAY_MS},
    // After trial -> excluded
    {questionId: 'info-038-en2fr', answeredAt: Date.parse(expiresAtIso) + 5000},
  ];

  assert.equal(countWordsSeenDuringTrial(history, windowMs), 2);
  assert.equal(buildTrialRecapLine(2, 3), 'Bilan de ton essai : 2 mots vus pendant tes 3 jours.');
  assert.equal(buildTrialRecapLine(0, 3), 'Bilan de ton essai : 0 mot vu pendant tes 3 jours.');
});
