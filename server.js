const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { cleanUsage } = require('./lib/data');
const { filterRows, summarize } = require('./lib/summary');

const ROOT = __dirname;
const cleaned = cleanUsage(JSON.parse(fs.readFileSync(path.join(ROOT, 'data/service-usage.json'), 'utf8')));
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

function sendJson(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

function handleRequest(req, res) {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (req.method !== 'GET') return sendJson(res, 405, { error: 'GET only' });
    if (url.pathname === '/api/services') return sendJson(res, 200, cleaned.services);
    if (url.pathname === '/api/summary') return sendJson(res, 200, summarize(cleaned, Object.fromEntries(url.searchParams)));
    if (url.pathname === '/api/usage') {
      const rows = filterRows(cleaned.rows, Object.fromEntries(url.searchParams));
      return sendJson(res, 200, rows);
    }
    const pathname = url.pathname === '/' ? '/index.html' : url.pathname;
    const file = path.resolve(ROOT, `public${pathname}`);
    if (!file.startsWith(path.resolve(ROOT, 'public') + path.sep)) return sendJson(res, 404, { error: 'Not found' });
    fs.readFile(file, (error, content) => {
      if (error) return sendJson(res, 404, { error: 'Not found' });
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' });
      res.end(content);
    });
  } catch (error) {
    return sendJson(res, error instanceof TypeError ? 400 : 500, { error: error.message });
  }
}

const server = http.createServer(handleRequest);

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => console.log(`Service usage dashboard listening on http://localhost:${port}`));
}

module.exports = { server, cleaned, handleRequest };
