# Contributing

## Ground rules

1. **Type safety is the contract.** tRPC inputs get Zod schemas in `contracts/`; DB types come from `typeof table.$inferSelect` — never hand-write entity interfaces.
2. **No raw SQL.** Drizzle's query builder only. If you need a query Drizzle can't express, open an issue first.
3. **The detector core stays pure.** `detectFromDailySeries` takes data, returns detections, touches no I/O. Side effects live in `runDetection`.
4. **Every control works.** A rendered button with no handler is a bug — implement it or delete it.

## Workflow

```bash
npm run check    # must pass with zero errors
npm run test     # add tests for any change to api/queries or api/jobs
npm run build    # must succeed before opening a PR
```

## Database changes

Edit `db/schema.ts` → `npm run db:push`. Never `db:push --force`; never drop tables to fix a failed migration.

## Security changes

Security middleware lives in `api/lib/security.ts`. If you raise a rate limit or weaken a CSP directive, the PR description must say why.
