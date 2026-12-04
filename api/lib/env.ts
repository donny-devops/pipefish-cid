import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value && process.env.NODE_ENV === "production") {
    throw new Error(
      `Missing required environment variable: ${name}. ` +
        `Set it (e.g. via fly secrets) before using features that depend on it.`,
    );
  }
  return value ?? "";
}

// Getters keep boot cheap: importing this module never throws, and a missing
// variable only fails the request that actually needs it. The DB pool itself
// is lazy (api/queries/connection.ts), so statics and /api/trpc/ping work
// without a database.
export const env = {
  get appId() {
    return required("APP_ID");
  },
  get appSecret() {
    return required("APP_SECRET");
  },
  isProduction: process.env.NODE_ENV === "production",
  get databaseUrl() {
    return required("DATABASE_URL");
  },
};
