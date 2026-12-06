# Service usage dashboard

A dependency-free Node dashboard for a daily operations review. It serves the API and static page from one process and uses only Node built-in modules.

## Run

Requires Node.js 18 or newer. From the project root:

```sh
npm start
```

Open [http://localhost:3000](http://localhost:3000). To use another port, set `PORT` before running. No `npm install` step or third-party runtime package is needed. The `prestart` script refreshes the checked-in offline snapshot from `data/service-usage.json` before serving the API.

You can also open `public/index.html` directly. That standalone view reads the bundled snapshot and applies the service and date filters in the browser; run `npm start` for the API-backed view.

## Test

```sh
npm test
```

Tests cover normalization, deduplication, invalid and missing values, ISO date parsing, missing days, anomaly flags, and API-summary filtering and date validation.

## API

- `GET /api/services` returns the normalized service names.
- `GET /api/summary?service=&from=&to=` returns request and error totals, error rate, valid cost total, the service with the highest average daily p95 latency, and scoped `dataQuality` counts/examples.
- `GET /api/usage?service=&from=&to=` returns cleaned rows, sorted by day then service. All query fields are optional.

Dates must be real `YYYY-MM-DD` calendar dates. An invalid or reversed date range returns HTTP 400. Error rate is total valid errors divided by total valid requests. Cost ignores invalid values. The latency card compares each service's mean of its recorded daily p95 values; it is not a combined percentile.

## Data profile and handling

The supplied file contains 241 rows with seven fields: `date` (ISO date string), `service` and `region` (strings), `requests`, `errors`, `p95_ms`, and `cost_usd` (numbers, with `p95_ms` also nullable). The date span is Oct 1–30, 2026. There are eight services after normalization. Fields are present consistently; dates are parseable, but one service-day is absent. The source has no whitespace-only service variant and no other missing fields.

| Finding | Example | Handling |
| --- | --- | --- |
| Exact duplicate makes the input 241 rows instead of 240 | `2026-10-12 payments-api`: 92,895 requests, 280 errors, 167 ms, $92.04 appears twice | Keep one exact copy; report the duplicate in `dataQuality`. |
| Service casing differs | `2026-10-19 Payments-API`, 588,035 requests, 737 errors, 46 ms, $147.03 | Trim and lowercase to `payments-api`; retain the row and report its original spelling. |
| Conflicting rows now share a normalized service-day | `2026-10-19 payments-api` also has the usual 95,398-request payments row | Retain both rather than guess which service label is correct; flag the collision. The summary includes both in all-service totals and in the normalized service filter. |
| One expected service-day is absent | No `web-gateway` row on `2026-10-19` | Do not invent a row; report the missing day. Other dates have coverage for all services. |
| Two p95 values are null | `media-resize`, Oct 5; `auth-api`, Oct 15 | Keep as unavailable and exclude from latency averages. |
| One cost is negative | `search`, Oct 9: `cost_usd: -130.28` | Replace that metric with null, exclude it from cost totals, and report it. |
| Search has sharp late-period latency and error spikes | Oct 30: `p95_ms: 1,389`, `errors: 9,911` (Oct 1: 225 ms, 2,192 errors) | Keep the observed values and flag search rows where p95 is at least 1,000 ms or errors are at least 5,000. These thresholds are explicit review signals, not data corrections. |
| Input order is not fully chronological | An Oct 25 ledger row follows Oct 26 rows | Sort API output by date and service; source file is left intact. |

No secrets or external service credentials are used. The attached source was copied into `data/service-usage.json` so the project runs from this folder.

## Scope and next change

The dashboard includes service and date filters, headline metrics, a daily table, visible quality notes, and loading/error states. I stopped at a local, read-only single-process dashboard: there is no search box, persistence, authentication, deployment setup, or automated alerting. If I had another hour, I would add a small trend chart showing daily error rate and latency so a lead can spot changes faster than by scanning the table.

Repository: [KhushalPanwarDev/service-usage-dashboard](https://github.com/KhushalPanwarDev/service-usage-dashboard).
