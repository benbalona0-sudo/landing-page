import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDownloadPercent,
  estimateEntriesSizeBytes,
  evaluateWifiOnlyDownload,
  isCellularConnection,
  normalizePremiumRow,
} from '../config/premiumContent';

test('evaluateWifiOnlyDownload blocks cellular when updateMode is wifi unless overridden', () => {
  assert.equal(isCellularConnection({type: 'cellular'}), true);
  assert.equal(isCellularConnection({type: 'wifi'}), false);
  assert.equal(isCellularConnection(null), false);

  const blocked = evaluateWifiOnlyDownload({
    updateMode: 'wifi',
    online: true,
    connection: {type: 'cellular'},
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.reason, 'wifi_only_cellular');

  const allowedOnWifi = evaluateWifiOnlyDownload({
    updateMode: 'wifi',
    online: true,
    connection: {type: 'wifi'},
  });
  assert.equal(allowedOnWifi.allowed, true);
  assert.equal(allowedOnWifi.reason, 'ok');

  const allowedAuto = evaluateWifiOnlyDownload({
    updateMode: 'auto',
    online: true,
    connection: {type: 'cellular'},
  });
  assert.equal(allowedAuto.allowed, true);

  const offline = evaluateWifiOnlyDownload({
    updateMode: 'auto',
    online: false,
    connection: {type: 'wifi'},
  });
  assert.equal(offline.allowed, false);
  assert.equal(offline.reason, 'offline');
});

test('normalizePremiumRow merges row metadata and payload safely and rejects malformed rows', () => {
  const valid = normalizePremiumRow({
    id: 'demo-culture-01',
    track: 'informatique',
    axis: 'culture',
    module: 'module-1',
    type: 'qcm',
    field: 'informatique',
    theme: 'culture',
    status: 'validated',
    payload: {
      question: 'Plus petite unité ?',
      choices: ['Bit', 'Octet'],
      answer_index: 0,
    },
    version: 3,
  });
  assert.ok(valid);
  assert.equal(valid?.id, 'demo-culture-01');
  assert.equal(valid?.field, 'informatique');
  assert.equal(valid?.theme, 'culture');
  assert.equal(valid?.module, 'module-1');
  assert.equal(valid?.version, 3);
  assert.equal(valid?.question, 'Plus petite unité ?');

  assert.equal(
    normalizePremiumRow({id: '', module: 'module-1', payload: {question: 'x'}}),
    null,
  );
  assert.equal(
    normalizePremiumRow({id: 'bad-payload', module: 'module-1', axis: 'culture', payload: null}),
    null,
  );
});

test('computeDownloadPercent and estimateEntriesSizeBytes behave safely', () => {
  assert.equal(computeDownloadPercent(0, 0), 0);
  assert.equal(computeDownloadPercent(200, 895), 22);
  assert.equal(computeDownloadPercent(895, 895), 100);
  assert.equal(computeDownloadPercent(950, 895), 100);
  assert.ok(estimateEntriesSizeBytes([{id: 'a', text: 'hello'}]) > 10);
});
