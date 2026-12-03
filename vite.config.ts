import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

const root = import.meta.dirname;

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(root, "src"),
      "@contracts": path.resolve(root, "contracts"),
      "@db": path.resolve(root, "db"),
      "@assets": path.resolve(root, "attached_assets"),
    },
  },
  build: {
    // The API server (api/lib/vite.ts) serves the frontend from dist/public.
    outDir: "dist/public",
  },
  server: {
    proxy: {
      // Backend listens on PORT 3000 (see fly.toml / Dockerfile).
      "/api": "http://localhost:3000",
    },
  },
});
