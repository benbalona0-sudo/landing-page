import test from 'node:test';
import assert from 'node:assert/strict';
import {APP_CONFIG} from './appConfig';
import {
  PAYMENT_REFRESH_INTERVAL_MS,
  buildWhatsappProofMessage,
  buildWhatsappProofUrl,
  formatDownloadSizeFr,
  getPaymentStatusDisplay,
  getSupportResponseTimeText,
  isWhatsappConfigured,
} from './payment';

test('getPaymentStatusDisplay returns exact wording and optional rejection reason', () => {
  assert.deepEqual(getPaymentStatusDisplay({status: 'en_attente'}), {
    tone: 'warning',
    shortLabel: 'En attente',
    label: 'En attente de vérification',
    reason: null,
  });

  assert.deepEqual(getPaymentStatusDisplay({status: 'confirmé'}), {
    tone: 'success',
    shortLabel: 'Confirmé',
    label: 'Paiement confirmé, Lumo Plus est activé',
    reason: null,
  });

  assert.deepEqual(getPaymentStatusDisplay({status: 'rejeté'}), {
    tone: 'error',
    shortLabel: 'Refusé',
    label: 'Paiement refusé',
    reason: null,
  });

  assert.deepEqual(
    getPaymentStatusDisplay({status: 'rejeté', rejection_reason: 'Référence introuvable'}),
    {
      tone: 'error',
      shortLabel: 'Refusé',
      label: 'Paiement refusé',
      reason: 'Référence introuvable',
    },
  );
});

test('WhatsApp config placeholders are not treated as real numbers and message includes only plan, ref, first name', () => {
  assert.equal(PAYMENT_REFRESH_INTERVAL_MS, 60_000);
  assert.equal(isWhatsappConfigured(APP_CONFIG.payment.whatsappNumber), false);
  assert.equal(getSupportResponseTimeText(APP_CONFIG.payment.supportResponseTime), null);
  assert.equal(
    buildWhatsappProofUrl({
      whatsappNumber: '[WHATSAPP_A_CONFIGURER]',
      planLabel: 'Mois',
      reference: 'MP123456',
      firstName: 'Koffi',
    }),
    null,
  );

  const msg = buildWhatsappProofMessage({
    planLabel: 'Mois',
    reference: 'MP123456',
    firstName: 'Koffi',
  });
  assert.equal(
    msg,
    "Bonjour Lumo, j'ai envoyé une preuve de paiement.\nOffre : Mois\nRéférence : MP123456\nPrénom : Koffi",
  );
  assert.equal(msg.includes('@'), false);

  const url = buildWhatsappProofUrl({
    whatsappNumber: '+229 01 97 00 00 00',
    planLabel: 'Semaine',
    reference: 'REF-42',
    firstName: '',
  });
  assert.ok(url?.startsWith('https://wa.me/2290197000000?text='));
  assert.equal(decodeURIComponent(url!.split('?text=')[1]).includes('Prénom'), false);
});

test('formatDownloadSizeFr formats real Plus content byte size', () => {
  assert.equal(formatDownloadSizeFr(APP_CONFIG.offline.plusContentSizeBytes), '706 Ko');
  assert.equal(formatDownloadSizeFr(1_572_864), '1,5 Mo');
  assert.equal(formatDownloadSizeFr(512), '512 o');
});
