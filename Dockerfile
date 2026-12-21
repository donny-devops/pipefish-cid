# syntax=docker/dockerfile:1
# build context: repo root
# Node 20 reached end-of-life in April 2026; 24 is the current LTS line.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000
# dist/boot.js is a self-contained bundle (deps inlined by esbuild) — no node_modules needed
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
# Run as the unprivileged user shipped with the official image (UID 1000)
USER node
EXPOSE 3000
# Same endpoint Fly.io checks (fly.toml)
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/api/trpc/ping" || exit 1
CMD ["node", "dist/boot.js"]
