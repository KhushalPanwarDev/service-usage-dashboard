const test = require('node:test');
const assert = require('node:assert/strict');
const { handleRequest } = require('../server');

function dispatch(pathname, method = 'GET') {
  return new Promise((resolve) => {
    const req = { method, url: pathname };
    const res = {
      writeHead(status, headers) { this.statusCode = status; this.headers = headers; },
      end(body) {
        const text = body?.toString();
        const value = !text ? null : (this.headers['Content-Type'].startsWith('application/json') ? JSON.parse(text) : text);
        resolve({ status: this.statusCode, headers: this.headers, body: value });
      }
    };
    handleRequest(req, res);
  });
}

test('API provides services, usage, and summary from the same cleaned rows', async () => {
  const [services, usage, summary] = await Promise.all([
    dispatch('/api/services'), dispatch('/api/usage?service=AUTH-API&from=2026-10-01&to=2026-10-02'),
    dispatch('/api/summary?service=AUTH-API&from=2026-10-01&to=2026-10-02')
  ]);
  assert.equal(services.status, 200);
  assert.equal(services.body.length, 8);
  assert.equal(usage.body.length, 2);
  assert.equal(summary.body.totalRequests, 361268);
  assert.equal(summary.body.dataQuality.counts.missingValues, 0);
});

test('page and stylesheet are served as static assets', async () => {
  const [page, stylesheet, summaryCore, offlineData] = await Promise.all([
    dispatch('/'), dispatch('/styles.css'), dispatch('/summary-core.js'), dispatch('/offline-data.js')
  ]);
  assert.equal(page.status, 200);
  assert.match(page.body, /id="service"/);
  assert.match(page.body, /id="quality-note"/);
  assert.match(page.body, /href="\.\/styles\.css"/);
  assert.match(page.body, /src="\.\/app\.js"/);
  assert.equal(stylesheet.status, 200);
  assert.match(stylesheet.body, /\.cards/);
  assert.equal(summaryCore.status, 200);
  assert.equal(offlineData.status, 200);
});

test('API rejects invalid ranges and non-GET requests', async () => {
  const [badDate, reversed, method] = await Promise.all([
    dispatch('/api/summary?from=2026-02-30'), dispatch('/api/usage?from=2026-10-20&to=2026-10-01'), dispatch('/api/services', 'POST')
  ]);
  assert.equal(badDate.status, 400);
  assert.equal(reversed.status, 400);
  assert.equal(method.status, 405);
});
