/** REST trigger for the anomaly detection job (ops/cron hook). */
import { Hono } from "hono";
import { runDetection } from "../jobs/detector";

export const jobsRoutes = new Hono();

jobsRoutes.post("/detect-anomalies", async (c) => {
  const result = await runDetection();
  return c.json({ ok: true, ...result });
});
