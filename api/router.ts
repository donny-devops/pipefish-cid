import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { createRouter, publicQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { anomalies, recommendations } from "@db/schema";
import { costFilterSchema } from "@contracts/types";
import {
  breakdown,
  dailyTrend,
  serviceDetail,
  summary,
  topResources,
} from "./queries/metrics";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),

  metrics: createRouter({
    summary: publicQuery.input(costFilterSchema).query(({ input }) =>
      summary(input),
    ),
    dailyTrend: publicQuery.input(costFilterSchema).query(({ input }) =>
      dailyTrend(input),
    ),
    byService: publicQuery.input(costFilterSchema).query(({ input }) =>
      breakdown(input, "service"),
    ),
    byEnvironment: publicQuery.input(costFilterSchema).query(({ input }) =>
      breakdown(input, "environment"),
    ),
    byTeam: publicQuery.input(costFilterSchema).query(({ input }) =>
      breakdown(input, "team"),
    ),
    byProvider: publicQuery.input(costFilterSchema).query(({ input }) =>
      breakdown(input, "provider"),
    ),
    serviceDetail: publicQuery
      .input(z.object({ filter: costFilterSchema, service: z.string().min(1) }))
      .query(({ input }) => serviceDetail(input.filter, input.service)),
    topResources: publicQuery.input(costFilterSchema).query(({ input }) =>
      topResources(input),
    ),
  }),

  anomalies: createRouter({
    list: publicQuery.query(async () => {
      const db = getDb();
      return db.select().from(anomalies).orderBy(desc(anomalies.day)).limit(20);
    }),
    setStatus: publicQuery
      .input(
        z.object({
          id: z.number().int().positive(),
          status: z.enum(["open", "acknowledged", "resolved"]),
        }),
      )
      .mutation(async ({ input }) => {
        const db = getDb();
        await db
          .update(anomalies)
          .set({ status: input.status })
          .where(eq(anomalies.id, input.id));
        return { ok: true };
      }),
  }),

  recommendations: createRouter({
    list: publicQuery.query(async () => {
      const db = getDb();
      return db
        .select()
        .from(recommendations)
        .orderBy(desc(recommendations.monthlySavingsUsd));
    }),
    setStatus: publicQuery
      .input(
        z.object({
          id: z.number().int().positive(),
          status: z.enum(["open", "in_progress", "applied", "dismissed"]),
        }),
      )
      .mutation(async ({ input }) => {
        const db = getDb();
        await db
          .update(recommendations)
          .set({ status: input.status })
          .where(eq(recommendations.id, input.id));
        return { ok: true };
      }),
  }),
});

export type AppRouter = typeof appRouter;
