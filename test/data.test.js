const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanUsage, normalizeService, parseDate } = require('../lib/data');
const raw = require('../data/service-usage.json');

test('service names are trimmed and case folded', () => {
  assert.equal(normalizeService(' Payments-API '), 'payments-api');
  const result = cleanUsage([{ ...raw[0], service: ' Payments-API ' }]);
  assert.equal(result.rows[0].service, 'payments-api');
  assert.deepEqual(result.issues.normalizedNames, [{ date: '2026-10-01', from: ' Payments-API ', to: 'payments-api' }]);
});

test('exact duplicates are dropped while conflicting service-day rows are flagged', () => {
  const result = cleanUsage(raw);
  assert.equal(raw.length - result.rows.length, 1);
  assert.deepEqual(result.issues.exactDuplicates, [{ date: '2026-10-12', service: 'payments-api' }]);
  assert.deepEqual(result.issues.conflictingServiceDays, [{ date: '2026-10-19', service: 'payments-api', count: 2 }]);
});

test('negative and invalid metric values are flagged and made unavailable; null latency stays unavailable', () => {
  const result = cleanUsage(raw);
  assert.ok(result.issues.invalidValues.some((item) => item.date === '2026-10-09' && item.field === 'cost_usd' && item.value === -130.28));
  assert.equal(result.rows.find((row) => row.date === '2026-10-09' && row.service === 'search').cost_usd, null);
  assert.equal(result.rows.find((row) => row.date === '2026-10-05' && row.service === 'media-resize').p95_ms, null);
});

test('date parser accepts real ISO calendar dates only and flags malformed rows', () => {
  assert.equal(parseDate('2026-10-01'), '2026-10-01');
  assert.equal(parseDate('2026-02-30'), null);
  assert.equal(parseDate('10/01/2026'), null);
  const result = cleanUsage([{ ...raw[0], date: '10/01/2026' }]);
  assert.equal(result.rows.length, 0);
  assert.equal(result.issues.dropped[0].reason, 'invalid date');
});

test('missing service-days are reported without inventing rows', () => {
  const result = cleanUsage(raw);
  assert.ok(result.issues.missingDays.some((item) => item.date === '2026-10-19' && item.service === 'web-gateway'));
  assert.equal(result.rows.some((row) => row.date === '2026-10-25' && row.service === 'web-gateway'), true);
});

test('late search latency and error spikes are retained and flagged', () => {
  const result = cleanUsage(raw);
  assert.ok(result.issues.outliers.some((item) => item.date === '2026-10-30' && item.p95_ms === 1389 && item.errors === 9911));
  assert.equal(result.rows.find((row) => row.date === '2026-10-30' && row.service === 'search').p95_ms, 1389);
});
