const serviceSelect = document.querySelector('#service');
const fromInput = document.querySelector('#from');
const toInput = document.querySelector('#to');
const statusNode = document.querySelector('#status');
const dashboard = document.querySelector('#dashboard');
const number = new Intl.NumberFormat('en-US');
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
let loadVersion = 0;

async function getJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  const value = await response.json();
  if (!response.ok) throw new Error(value.error || `Request failed (${response.status})`);
  return value;
}

function makeQuery() {
  const query = new URLSearchParams();
  if (serviceSelect.value) query.set('service', serviceSelect.value);
  if (fromInput.value) query.set('from', fromInput.value);
  if (toInput.value) query.set('to', toInput.value);
  return query.toString();
}

function setText(id, value) { document.getElementById(id).textContent = value; }

function showError(message, showRunHelp = false) {
  statusNode.hidden = false;
  statusNode.classList.add('error');
  statusNode.replaceChildren();
  const text = document.createElement('span');
  text.textContent = message;
  statusNode.append(text);
  if (showRunHelp) {
    const help = document.createElement('span');
    help.append(' Start the app in the project folder with ');
    const command = document.createElement('code');
    command.textContent = 'npm start';
    help.append(command, ', then open ');
    const link = document.createElement('a');
    link.href = 'http://localhost:3000';
    link.textContent = 'http://localhost:3000';
    help.append(link, '.');
    statusNode.append(help);
  }
  dashboard.hidden = true;
}

function showLoading() {
  statusNode.hidden = false;
  statusNode.classList.remove('error');
  statusNode.replaceChildren();
  const spinner = document.createElement('span');
  spinner.className = 'spinner';
  spinner.setAttribute('aria-hidden', 'true');
  statusNode.append(spinner, document.createTextNode('Loading usage data…'));
  dashboard.hidden = true;
}

function showOfflineNotice() {
  statusNode.hidden = false;
  statusNode.classList.remove('error');
  statusNode.textContent = 'Offline snapshot loaded from the bundled dataset. Run npm start to use the local API.';
}

function renderSummary(summary) {
  setText('error-rate', summary.errorRate === null ? 'No data' : `${summary.errorRate.toFixed(2)}%`);
  setText('error-detail', `${number.format(summary.totalErrors)} errors / ${number.format(summary.totalRequests)} requests`);
  setText('cost', summary.totalCostUsd === null ? 'No data' : currency.format(summary.totalCostUsd));
  const worst = summary.worstAverageP95;
  setText('latency', worst ? `${number.format(worst.p95_ms)} ms` : 'No data');
  setText('latency-detail', worst ? `${worst.service} · ${worst.observations} valid days` : 'No valid latency readings');
  setText('quality-note', summary.dataQuality.note);
  const list = document.querySelector('#quality-list');
  list.replaceChildren();
  for (const [category, samples] of Object.entries(summary.dataQuality.samples)) {
    const item = document.createElement('li');
    item.textContent = `${category}: ${samples.map((sample) => sample.date ? `${sample.date}${sample.service ? ` ${sample.service}` : ''}` : JSON.stringify(sample)).join(', ')}${summary.dataQuality.counts[category] > samples.length ? ` (+${summary.dataQuality.counts[category] - samples.length} more)` : ''}`;
    list.append(item);
  }
}

function renderRows(rows) {
  const body = document.querySelector('#rows');
  body.replaceChildren();
  setText('row-count', `${number.format(rows.length)} rows`);
  if (!rows.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 6; td.className = 'empty'; td.textContent = 'No usage rows match these filters.';
    tr.append(td); body.append(tr); return;
  }
  for (const row of rows) {
    const tr = document.createElement('tr');
    const cells = [row.date, row.service, row.requests === null ? '—' : number.format(row.requests), row.errors === null ? '—' : number.format(row.errors), row.p95_ms === null ? '—' : `${number.format(row.p95_ms)} ms`, row.cost_usd === null ? '—' : currency.format(row.cost_usd)];
    cells.forEach((value, index) => {
      const td = document.createElement('td'); td.textContent = value;
      if (index === 1) td.className = 'service';
      tr.append(td);
    });
    body.append(tr);
  }
}

async function load() {
  const currentLoad = ++loadVersion;
  const from = fromInput.value;
  const to = toInput.value;
  document.querySelector('#period-text').textContent = from && to ? `${from} — ${to}` : from ? `From ${from}` : to ? `Through ${to}` : '30 day overview';
  if (from && to && from > to) {
    showError('The start date must be on or before the end date.');
    return;
  }
  showLoading();
  try {
    let summary;
    let rows;
    if (window.location.protocol === 'file:') {
      const query = { service: serviceSelect.value, from, to };
      const snapshot = window.SERVICE_USAGE_OFFLINE;
      rows = ServiceUsageSummary.filterRows(snapshot.rows, query);
      summary = ServiceUsageSummary.summarize(snapshot, query);
    } else {
      const query = makeQuery();
      [summary, rows] = await Promise.all([getJson(`/api/summary${query ? `?${query}` : ''}`), getJson(`/api/usage${query ? `?${query}` : ''}`)]);
    }
    if (currentLoad !== loadVersion) return;
    renderSummary(summary); renderRows(rows);
    if (window.location.protocol === 'file:') showOfflineNotice();
    else statusNode.hidden = true;
    dashboard.hidden = false;
  } catch (error) {
    if (currentLoad !== loadVersion) return;
    const unreachable = error instanceof TypeError || error.name === 'TimeoutError' || error.name === 'AbortError';
    showError(unreachable ? 'Could not reach the usage API.' : `Could not load usage data: ${error.message}`, unreachable);
  }
}

async function init() {
  try {
    const services = window.location.protocol === 'file:'
      ? (window.SERVICE_USAGE_OFFLINE?.services ?? (() => { throw new Error('The bundled data snapshot is missing.'); })())
      : await getJson('/api/services');
    for (const service of services) {
      const option = document.createElement('option'); option.value = service; option.textContent = service; serviceSelect.append(option);
    }
    serviceSelect.addEventListener('change', load);
    fromInput.addEventListener('change', load); toInput.addEventListener('change', load);
    document.querySelector('#reset').addEventListener('click', () => { serviceSelect.value = ''; fromInput.value = ''; toInput.value = ''; load(); });
    await load();
  } catch (error) {
    const unreachable = error instanceof TypeError || error.name === 'TimeoutError' || error.name === 'AbortError';
    showError(unreachable ? 'Could not reach the usage API.' : `Could not load services: ${error.message}`, unreachable);
  }
}

init();
