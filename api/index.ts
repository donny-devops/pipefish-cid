/** Production server entry — bundled to dist/boot.js by `npm run build:server`. */
import { serve } from "@hono/node-server";
import type { HttpBindings } from "@hono/node-server";
import { Hono } from "hono";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { createContext } from "./context";
import { env } from "./lib/env";
import { serveStaticFiles } from "./lib/vite";
import { appRouter } from "./router";
import { jobsRoutes } from "./routes/jobs";

const app = new Hono<{ Bindings: HttpBindings }>();

// API routes must be registered before the catch-all static middleware.
app.all("/api/trpc/*", (c) =>
  fetchRequestHandler({
    endpoint: "/api/trpc",
    req: c.req.raw,
    router: appRouter,
    createContext,
  }),
);

app.route("/api/jobs", jobsRoutes);

serveStaticFiles(app);

const port = Number(process.env.PORT ?? 3000);

const server = serve({ fetch: app.fetch, port }, (info) => {
  console.log(
    `pipefish-cid listening on :${info.port} (${env.isProduction ? "production" : "development"})`,
  );
});

let shuttingDown = false;
function shutdown(signal: NodeJS.Signals) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received — closing HTTP server`);
  server.close(() => process.exit(0));
  // Force-exit if connections keep the server alive.
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
