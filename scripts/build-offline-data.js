const fs = require('node:fs');
const path = require('node:path');
const { cleanUsage } = require('../lib/data');

const root = path.resolve(__dirname, '..');
const source = JSON.parse(fs.readFileSync(path.join(root, 'data/service-usage.json'), 'utf8'));
const cleaned = cleanUsage(source);
const bundle = `globalThis.SERVICE_USAGE_OFFLINE = ${JSON.stringify(cleaned)};\n`;
fs.writeFileSync(path.join(root, 'public/offline-data.js'), bundle);
