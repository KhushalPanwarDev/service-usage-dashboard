const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanUsage } = require('../lib/data');
const { filterRows, summarize } = require('../lib/summary');
const cleaned = cleanUsage(require('../data/service-usage.json'));

test('service and date filters scope rows and summary numbers', () => {
  const rows = filterRows(cleaned.rows, { service: 'AUTH-API', from: '2026-10-01', to: '2026-10-02' });
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((row) => row.date), ['2026-10-01', '2026-10-02']);
  const result = summarize(cleaned, { service: 'auth-api', from: '2026-10-01', to: '2026-10-02' });
  assert.equal(result.totalRequests, 361268);
  assert.equal(result.totalErrors, 669);
  assert.ok(Math.abs(result.errorRate - (669 / 361268 * 100)) < 1e-10);
});

test('invalid or reversed date filters are rejected', () => {
  assert.throws(() => filterRows(cleaned.rows, { from: '2026-02-30' }), /valid YYYY-MM-DD/);
  assert.throws(() => filterRows(cleaned.rows, { from: '2026-10-10', to: '2026-10-01' }), /on or before/);
});
