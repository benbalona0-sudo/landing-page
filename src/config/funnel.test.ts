import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FUNNEL_EVENTS,
  findNewConfirmedPaymentIds,
  isValidFunnelEvent,
} from './funnel';

test('isValidFunnelEvent accepts only the 7 allowed funnel events', () => {
  assert.deepEqual([...FUNNEL_EVENTS], [
    'onboarding_done',
    'lesson_done',
    'locked_module_view',
    'paywall_view',
    'trial_started',
    'payment_request',
    'payment_confirmed',
  ]);

  for (const event of FUNNEL_EVENTS) {
    assert.equal(isValidFunnelEvent(event), true);
  }

  assert.equal(isValidFunnelEvent('unknown_event'), false);
  assert.equal(isValidFunnelEvent(''), false);
  assert.equal(isValidFunnelEvent(' lesson_done '), false);
  assert.equal(isValidFunnelEvent(null), false);
  assert.equal(isValidFunnelEvent(undefined), false);
});

test('findNewConfirmedPaymentIds counts each confirmed payment only once locally', () => {
  const payments = [
    {id: 'pay-1', status: 'en_attente'},
    {id: 'pay-2', status: 'confirmé'},
    {id: 'pay-3', status: 'rejeté'},
    {id: 'pay-4', status: 'confirmé'},
  ];

  assert.deepEqual(findNewConfirmedPaymentIds(payments, []), ['pay-2', 'pay-4']);
  assert.deepEqual(findNewConfirmedPaymentIds(payments, ['pay-2']), ['pay-4']);
  assert.deepEqual(findNewConfirmedPaymentIds(payments, ['pay-2', 'pay-4']), []);
});
