# Deployment

PipeFish CID is a **dynamic full-stack app** (Hono server + MySQL + scheduled jobs) — it is not a static site. The build produces a self-contained Node bundle (`dist/boot.js`, dependencies inlined) plus static assets in `dist/public/`.

> **Static hosts (Netlify / Vercel static / GitHub Pages) cannot run this app as-is** — there is no serverless function adapter and the anomaly detector needs a persistent process and a MySQL connection. Use a container host or VM.

## Build contract

```bash
npm install            # npm ci once package-lock.json is in the repo
npm run build          # -> dist/boot.js + dist/public/
node dist/boot.js      # serves API + statics on PORT (default 3000)
```

Required environment: `DATABASE_URL` (MySQL). See `.env.example`.

## fly.io

`fly.toml` and `Dockerfile` are included at the repo root.

```bash
fly launch --no-deploy          # adopts fly.toml
fly secrets set DATABASE_URL="mysql://user:pass@host:3306/pipefish-cid"
fly deploy
```

Database options on fly.io: an external MySQL (PlanetScale, Aiven, Railway) is the lowest-ops path; a fly-volume-backed MySQL container works for demos but you own backups.

Tests run in CI (see `.github/workflows/ci.yml`), not at container boot — the image starts straight into the server.

## Any VM / bare metal

```bash
git clone <repo> && cd pipefish-cid
npm install && npm run build
DATABASE_URL=... PORT=3000 node dist/boot.js
```

Put nginx or Caddy in front for TLS. The app sets its own security headers; don't strip them.

## Post-deploy smoke test

```bash
curl -fsS https://<host>/api/trpc/ping                    # {"result":{"data":{"json":{"ok":true,...}}}}
curl -s -X POST https://<host>/api/jobs/detect-anomalies  # first detection run
curl -fsSI https://<host>/ | grep -i content-security     # headers present
```
