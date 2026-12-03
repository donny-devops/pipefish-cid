import { relations } from "drizzle-orm";
import { anomalies, costDaily } from "./schema";

export const costDailyRelations = relations(costDaily, ({ many }) => ({
  anomalies: many(anomalies),
}));

export const anomaliesRelations = relations(anomalies, ({ one }) => ({
  costDaily: one(costDaily, {
    fields: [anomalies.costDailyId],
    references: [costDaily.id],
  }),
}));
