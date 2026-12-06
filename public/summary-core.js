(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ServiceUsageSummary = api;
})(globalThis, function () {
  function normalizeService(value) { return typeof value === 'string' ? value.trim().toLowerCase() : ''; }
  function parseDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : value;
  }
  function filterRows(rows, query = {}) {
    const service = query.service ? normalizeService(query.service) : '';
    const from = query.from ? parseDate(query.from) : null;
    const to = query.to ? parseDate(query.to) : null;
    if ((query.from && !from) || (query.to && !to)) throw new TypeError('from and to must be valid YYYY-MM-DD dates');
    if (from && to && from > to) throw new TypeError('from must be on or before to');
    return rows.filter((row) => (!service || row.service === service) && (!from || row.date >= from) && (!to || row.date <= to))
      .sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service));
  }
  function summarize(cleaned, query = {}) {
    const rows = filterRows(cleaned.rows, query);
    const sum = (field) => rows.reduce((total, row) => total + (typeof row[field] === 'number' ? row[field] : 0), 0);
    const totalRequests = sum('requests');
    const totalErrors = sum('errors');
    const latencyByService = new Map();
    for (const row of rows) {
      if (typeof row.p95_ms !== 'number') continue;
      const item = latencyByService.get(row.service) ?? { total: 0, count: 0 };
      item.total += row.p95_ms;
      item.count += 1;
      latencyByService.set(row.service, item);
    }
    const worst = [...latencyByService].map(([service, value]) => ({ service, p95_ms: Math.round(value.total / value.count), observations: value.count })).sort((a, b) => b.p95_ms - a.p95_ms)[0] ?? null;
    const scoped = (item) => {
      const from = query.from ? parseDate(query.from) : null;
      const to = query.to ? parseDate(query.to) : null;
      if (item.date && from && item.date < from) return false;
      if (item.date && to && item.date > to) return false;
      const service = query.service ? normalizeService(query.service) : '';
      return !service || normalizeService(item.service ?? item.to) === service;
    };
    const qualitySets = Object.fromEntries(Object.entries(cleaned.issues).map(([name, items]) => [name, items.filter(scoped)]));
    const counts = Object.fromEntries(Object.entries(qualitySets).map(([name, items]) => [name, items.length]));
    const labels = {
      exactDuplicates: 'exact duplicate rows removed', invalidValues: 'invalid metric values excluded', missingValues: 'missing latency values',
      normalizedNames: 'service names normalized', conflictingServiceDays: 'service-days with conflicting rows',
      missingDays: 'missing service-days', dropped: 'rows dropped for invalid fields', outliers: 'high search latency or error readings flagged'
    };
    const notes = Object.entries(counts).filter(([, count]) => count > 0).map(([name, count]) => `${count} ${labels[name] ?? name}`);
    return {
      totalRequests, totalErrors,
      errorRate: totalRequests ? totalErrors / totalRequests * 100 : null,
      totalCostUsd: rows.some((row) => typeof row.cost_usd === 'number') ? Math.round(sum('cost_usd') * 100) / 100 : null,
      worstAverageP95: worst,
      dataQuality: { counts, samples: Object.fromEntries(Object.entries(qualitySets).filter(([, items]) => items.length).map(([name, items]) => [name, items.slice(0, 4)])), note: notes.length ? notes.join('; ') : 'No data quality issues in this selection.' }
    };
  }
  return { filterRows, summarize };
});
