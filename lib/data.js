const REQUIRED_FIELDS = ['date', 'service', 'region', 'requests', 'errors', 'p95_ms', 'cost_usd'];
const METRICS = ['requests', 'errors', 'p95_ms', 'cost_usd'];

function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : value;
}

function normalizeService(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function cleanUsage(input) {
  if (!Array.isArray(input)) throw new TypeError('Usage data must be a JSON array');
  const issues = { dropped: [], invalidValues: [], missingValues: [], normalizedNames: [], exactDuplicates: [], conflictingServiceDays: [], missingDays: [], outliers: [] };
  const rows = [];
  const exactSeen = new Set();

  for (const source of input) {
    const missingFields = REQUIRED_FIELDS.filter((field) => !Object.hasOwn(source ?? {}, field));
    const date = parseDate(source?.date);
    const service = normalizeService(source?.service);
    if (missingFields.length || !date || !service) {
      issues.dropped.push({ date: source?.date ?? null, service: source?.service ?? null, reason: !date ? 'invalid date' : !service ? 'invalid service' : `missing fields: ${missingFields.join(', ')}` });
      continue;
    }

    const row = { ...source, date, service };
    if (source.service !== service) issues.normalizedNames.push({ date, from: source.service, to: service });
    for (const field of METRICS) {
      const value = source[field];
      if (value === null && field === 'p95_ms') {
        issues.missingValues.push({ date, service, field });
        continue;
      }
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
        issues.invalidValues.push({ date, service, field, value });
        row[field] = null;
      }
    }
    if (row.service === 'search' && ((row.p95_ms ?? 0) >= 1000 || (row.errors ?? 0) >= 5000)) {
      issues.outliers.push({ date, service, p95_ms: row.p95_ms, errors: row.errors });
    }

    const exactKey = JSON.stringify(Object.fromEntries(Object.entries(source).sort(([a], [b]) => a.localeCompare(b))));
    if (exactSeen.has(exactKey)) {
      issues.exactDuplicates.push({ date, service });
      continue;
    }
    exactSeen.add(exactKey);
    rows.push(row);
  }

  const serviceDays = new Map();
  for (const row of rows) {
    const key = `${row.service}|${row.date}`;
    serviceDays.set(key, (serviceDays.get(key) ?? 0) + 1);
  }
  for (const [key, count] of serviceDays) {
    if (count > 1) {
      const [service, date] = key.split('|');
      issues.conflictingServiceDays.push({ date, service, count });
    }
  }

  const dates = rows.map((row) => row.date).sort();
  const services = [...new Set(rows.map((row) => row.service))].sort();
  if (dates.length) {
    const start = new Date(`${dates[0]}T00:00:00.000Z`);
    const end = new Date(`${dates.at(-1)}T00:00:00.000Z`);
    for (const service of services) {
      for (let day = new Date(start); day <= end; day.setUTCDate(day.getUTCDate() + 1)) {
        const date = day.toISOString().slice(0, 10);
        if (!serviceDays.has(`${service}|${date}`)) issues.missingDays.push({ date, service });
      }
    }
  }

  return { rows, issues, services, dateRange: dates.length ? { from: dates[0], to: dates.at(-1) } : null };
}

module.exports = { cleanUsage, normalizeService, parseDate };
