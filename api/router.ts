import { initTRPC, TRPCError } from "@trpc/server";
import { asc, desc, eq, gte } from "drizzle-orm";
import superjson from "superjson";
import { z } from "zod";
import type { TrpcContext } from "./context";
import { getDb } from "./queries/connection";
import { anomalies, costDaily, savingsActions } from "@db/schema";

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
});

export const router = t.router;
export const publicProcedure = t.procedure;

const windowInput = z.object({
  days: z.number().int().min(1).max(90).default(30),
});

function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

const costsRouter = router({
  /** Raw daily telemetry rows for the trailing window. */
  daily: publicProcedure.input(windowInput).query(async ({ input }) => {
    const db = getDb();
    return db
      .select()
      .from(costDaily)
      .where(gte(costDaily.usageDate, isoDaysAgo(input.days)))
      .orderBy(asc(costDaily.usageDate));
  }),

  /** Trailing-window totals per provider, sorted by spend descending. */
  byProvider: publicProcedure.input(windowInput).query(async ({ input }) => {
    const db = getDb();
    const rows = await db
      .select({
        provider: costDaily.provider,
        amountCents: costDaily.amountCents,
      })
      .from(costDaily)
      .where(gte(costDaily.usageDate, isoDaysAgo(input.days)));

    const totals = new Map<string, number>();
    let totalCents = 0;
    for (const row of rows) {
      totals.set(row.provider, (totals.get(row.provider) ?? 0) + row.amountCents);
      totalCents += row.amountCents;
    }

    return {
      days: input.days,
      totalCents,
      providers: [...totals.entries()]
        .map(([provider, cents]) => ({ provider, totalCents: cents }))
        .sort((a, b) => b.totalCents - a.totalCents),
    };
  }),
});

const anomaliesRouter = router({
  list: publicProcedure
    .input(
      z.object({
        status: z.enum(["open", "acknowledged", "resolved"]).optional(),
      }),
    )
    .query(async ({ input }) => {
      const db = getDb();
      const base = db.select().from(anomalies);
      const filtered = input.status
        ? base.where(eq(anomalies.status, input.status))
        : base;
      return filtered.orderBy(desc(anomalies.usageDate)).limit(100);
    }),

  acknowledge: publicProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = getDb();
      await db
        .update(anomalies)
        .set({ status: "acknowledged" })
        .where(eq(anomalies.id, input.id));
      const [updated] = await db
        .select()
        .from(anomalies)
        .where(eq(anomalies.id, input.id))
        .limit(1);
      if (!updated) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: `Anomaly ${input.id} not found`,
        });
      }
      return updated;
    }),
});

const savingsRouter = router({
  list: publicProcedure.query(async () => {
    const db = getDb();
    return db
      .select()
      .from(savingsActions)
      .orderBy(desc(savingsActions.monthlySavingsCents));
  }),
});

export const appRouter = router({
  ping: publicProcedure.query(() => ({
    ok: true as const,
    timestamp: new Date().toISOString(),
  })),
  costs: costsRouter,
  anomalies: anomaliesRouter,
  savings: savingsRouter,
});

export type AppRouter = typeof appRouter;
