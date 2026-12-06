const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanUsage } = require('../lib/data');
const { summarize, filterRows } = require('../lib/summary');
const raw = require('../data/service-usage.json');
require('../public/offline-data.js');
const offline = globalThis.SERVICE_USAGE_OFFLINE;

test('bundled snapshot stays in sync with the source file', () => {
  assert.deepEqual(offline, cleanUsage(raw));
});

test('standalone page filtering and summary match the API for the same selection', () => {
  const query = { service: 'search', from: '2026-10-21', to: '2026-10-30' };
  const expected = cleanUsage(raw);
  assert.deepEqual(filterRows(offline.rows, query), filterRows(expected.rows, query));
  assert.deepEqual(summarize(offline, query), summarize(expected, query));
});
