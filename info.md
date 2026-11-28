Stack: Node.js 20, React 19, TypeScript, Tailwind CSS v3.4.19, Vite v7.2.4,
Hono + tRPC 11 + Drizzle ORM (MySQL), Vitest.

UI primitives vendored from shadcn/ui — only what the app imports:
  button, dialog, input, label, separator, sheet, skeleton, textarea,
  toggle, tooltip

Structure:
  api/               Hono server: boot, router, queries, jobs, lib
  contracts/         Shared Zod schemas + types (client <-> server)
  db/                Drizzle schema + deterministic seed
  src/components/    Dashboard panels (KpiStrip, TrendPanel, BreakdownPanel,
                     AnomalyFeed, SavingsPanel, ResourcesTable, ServiceDrawer,
                     Ticker, FilterBar, TopBar) + ui/ primitives
  src/pages/         Dashboard page
  tests/             Vitest suites (window math, detector engine, contracts)
  scripts/           generate-icons.mjs (pure-Node PWA icon generator)
  index.html         Entry point
  vite.config.ts     Build + dev server config
  tailwind.config.js Theme tokens (PipeFish cyan/magenta)
