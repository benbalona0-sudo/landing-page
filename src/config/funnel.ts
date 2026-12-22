export const FUNNEL_EVENTS = [
  'onboarding_done',
  'lesson_done',
  'locked_module_view',
  'paywall_view',
  'trial_started',
  'payment_request',
  'payment_confirmed',
] as const;

export type FunnelEvent = (typeof FUNNEL_EVENTS)[number];

const FUNNEL_EVENT_SET: ReadonlySet<string> = new Set(FUNNEL_EVENTS);

export function isValidFunnelEvent(value: unknown): value is FunnelEvent {
  return typeof value === 'string' && FUNNEL_EVENT_SET.has(value);
}

export function findNewConfirmedPaymentIds(
  payments: ReadonlyArray<{id: string; status: string}>,
  alreadyTrackedIds: ReadonlyArray<string>,
): string[] {
  const seen = new Set(alreadyTrackedIds);
  const newlyConfirmed: string[] = [];

  for (const payment of payments) {
    if (!payment || payment.status !== 'confirmé') {
      continue;
    }
    if (typeof payment.id !== 'string' || payment.id.length === 0) {
      continue;
    }
    if (!seen.has(payment.id)) {
      seen.add(payment.id);
      newlyConfirmed.push(payment.id);
    }
  }

  return newlyConfirmed;
}
