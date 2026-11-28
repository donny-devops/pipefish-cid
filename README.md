# PipeFish CID — Cost Intelligence Dashboard

![TypeScript](https://img.shields.io/badge/TypeScript-100%25-3178c6)
![React 19](https://img.shields.io/badge/React-19-61dafb)
![tRPC](https://img.shields.io/badge/tRPC-11-2596be)
![Drizzle ORM](https://img.shields.io/badge/Drizzle-MySQL-c5f74f)
![CI](https://github.com/donny-devops/pipefish-cid/actions/workflows/ci.yml/badge.svg)
![Tests](https://img.shields.io/badge/tests-18%20passing-34d399)
![License](https://img.shields.io/badge/license-MIT-blue)

A full-stack **FinOps console** that turns raw multi-cloud billing data into decisions: spend telemetry across AWS / Azure / GCP, a real **anomaly-detection engine** (14-day baseline, statistical guards against noise), a **savings pipeline** with persistent workflow state, and budget-vs-forecast tracking — wrapped in a mission-control UI.

## Views

| View | What you see |
|---|---|
| Mission control (dark) | Live spend ticker, 6-KPI strip with sparklines and budget burn, 30-day stacked trend with prior-window ghost |
| Service drill-down | Per-service daily series, anomaly markers, top-cost resources |
| Anomaly feed | Detector-raised spikes with expected-vs-actual economics, acknowledge/resolve workflow |
| Mobile (375px) | Same console, single-column, 44px+ touch targets, bottom-sheet drill-down |

<!-- Screenshots live in docs/screenshots/ as binary assets (the repo is pushed via a
     text-only channel, so PNGs are added on the first local `git push`; PWA icons are
     reproducible from source with `node scripts/generate-icons.mjs`). Once pushed,
     replace this table with:

![PipeFish CID dashboard — dark theme](docs/screenshots/dashboard-dark.png)

<details>
<summary>More screenshots (light theme, mobile, drill-down)</summary>

![Light theme](docs/screenshots/dashboard-light.png)
![Mobile](docs/screenshots/mobile.png)
![Service drill-down](docs/screenshots/drilldown.png)

</details>
-->

## Why this exists

Most cost dashboards stop at "here's a chart." PipeFish CID closes the loop:

1. **Detect** — a scheduled job scans every (provider × service × environment) daily series, compares each day against its trailing 14-day baseline, and pages only when *both* a relative (+80%) and an absolute ($25/day) guard trip — so a $2 service spiking 500% stays noise, and a Lambda retry storm doesn't.
2. **Triage** — anomalies land in a feed with expected-vs-actual economics; acknowledge/resolve actions are real persisted mutations.
3. **Act** — a savings pipeline tracks rightsizing / idle / commitment / storage / network recommendations through `open → in_progress → applied`, so "we could save $7K/mo" becomes an auditable ledger of what was actually harvested.

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI[React 19 + Tailwind<br/>Recharts] --> QC[React Query<br/>+ tRPC client]
    end
    QC -->|HTTP batch, superjson| API[Hono server<br/>tRPC 11 router]
    CRON[detector schedule<br/>boot + every 6h] --> DET
    API --> Q[api/queries<br/>window math + aggregations]
    API --> DET[api/jobs/detector<br/>baseline anomaly engine]
    Q --> DB[(MySQL<br/>Drizzle ORM)]
    DET --> DB
```

- **End-to-end types**: Zod input contracts live in `contracts/`; `AppRouter` type flows to the client — no hand-written API types anywhere.
- **Idempotent detection**: unique key on `(day, provider, service, environment)` + existence check; the job re-runs safely every 6h and via `POST /api/jobs/detect-anomalies`.
- **The detector core is a pure function** (`detectFromDailySeries`) — no I/O, exhaustively unit-tested (spike echo suppression, baseline warm-up, both noise guards, severity ladder, boundary days).

## Security posture

| Control | Implementation |
|---|---|
| Input validation | Zod schemas on every tRPC input; enum-locked filter dimensions (injection-safe by construction) |
| Rate limiting | Fixed-window limiter, 300 req/min/IP on `/api/*`, `429` + `Retry-After` |
| Security headers | CSP (script-src 'self'), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` |
| Secrets | All credentials in `.env` (gitignored); `.env.example` documents the contract; nothing secret in the client bundle |
| Body limits | 256 KB cap on tRPC payloads (template default was 50 MB) |
| Error handling | Generic 500s to callers; stacks only in the server log; secret values redacted from logs |
| SQL safety | Drizzle parameterized queries only — no string-concatenated SQL |

## Testing

```bash
npm run test    # 18 tests: window math, detector engine, schema validation
npm run check   # strict TypeScript across app + server + contracts
```

The test suite targets the code that *lies to you in production*: UTC window boundaries (month/leap-year crossings), the detector's noise guards and echo suppression, and schema rejection of malformed/injected filter values.

## Quick start

```bash
cp .env.example .env        # fill DATABASE_URL (MySQL)
npm install
node scripts/generate-icons.mjs   # PWA icons are generated, not committed (pure-Node PNG encoder)
npm run db:push             # sync schema
npx tsx db/seed.ts          # 120 days of realistic synthetic billing data
npx tsx api/jobs/run-detector.ts   # detector finds the anomalies itself
npm run dev                 # http://localhost:3000
```

Production: `npm run build && npm start` (bundled `dist/boot.js`, statics + API + scheduled detection in one process).

## Deployment

This is a dynamic app (Node server + MySQL) — container or VM hosts, not static hosting. `Dockerfile` + `fly.toml` are included; see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for fly.io, VM, and post-deploy smoke tests.

Icons are reproducible from source: `node scripts/generate-icons.mjs` regenerates the whole PWA icon set (pure-Node PNG encoder, no binary assets required).

## Data model

| Table | Purpose |
|---|---|
| `cost_records` | Daily cost line items (provider/service/env/team/region) — the telemetry spine |
| `budgets` | Monthly budget per team (drives MTD % and forecast variance) |
| `anomalies` | Detector output with severity, lifecycle status, expected-vs-actual |
| `recommendations` | FinOps actions with $/mo savings, effort, and workflow state |
| `resources` | Top cost drivers with CPU utilization signal |

The seeded dataset is deterministic (`mulberry32`) and models real spend physics: weekday/weekend seasonality, per-service growth trends, env weighting, and injected incident windows (retry storm, ASG misconfig, GPU spot fallback, missing lifecycle rule, unpartitioned queries) — the detector discovers all five on its own.

## Performance

- Vendor chunk splitting (react / charts / query) — app-code deploys don't bust vendor cache
- HTTP batching on tRPC (6 panels hydrate in ~2 requests)
- PWA: installable, service worker with network-first HTML and cache-first immutable assets

## Roadmap (real integrations)

- AWS CUR → S3 ingest, Azure Cost Management API, GCP BigQuery billing export
- Slack/PagerDuty alert delivery for critical anomalies
- Per-tenant auth (SSO/OIDC) + row-level scoping

## License

MIT — see [LICENSE](LICENSE).
