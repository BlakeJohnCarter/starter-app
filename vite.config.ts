/// <reference types="vitest/config" />
import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// PREVIEW_PRODUCTION_HEADERS=1 serves the build with vercel.json's headers, so the OWASP ZAP scan
// (.github/workflows/zap.yml) checks what production sends. Off by default: the production CSP blocks the local API.
const vercel = JSON.parse(readFileSync(new URL("./vercel.json", import.meta.url), "utf8")) as {
  headers: { source: string; headers: { key: string; value: string }[] }[];
};
const productionHeaders = Object.fromEntries(
  (vercel.headers.find((h) => h.source === "/(.*)")?.headers ?? []).map((h) => [h.key, h.value]),
);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@domain": fileURLToPath(new URL("./supabase/functions/_shared/domain", import.meta.url)),
    },
  },
  server: { port: 5173 },
  preview: { headers: process.env.PREVIEW_PRODUCTION_HEADERS === "1" ? productionHeaders : {} },
  test: {
    // Coverage gate on the rules every layer shares. UI is covered by e2e, the database by tests/api.
    coverage: {
      provider: "v8",
      include: ["supabase/functions/_shared/domain/**/*.ts", "scripts/harness/tests-changed.ts"],
      exclude: ["**/*.test.ts"],
      thresholds: { lines: 90, functions: 90, branches: 85, statements: 90 },
      reporter: ["text-summary"],
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          globals: true,
          environment: "jsdom",
          setupFiles: ["./src/test/setup.ts"],
          include: ["src/**/*.test.{ts,tsx}", "supabase/functions/_shared/**/*.test.ts", "scripts/**/*.test.ts"],
        },
      },
      {
        // Endpoint tests: real PostgREST + Auth + edge functions on the local Supabase stack.
        extends: true,
        test: {
          name: "api",
          environment: "node",
          include: ["tests/api/**/*.test.ts"],
          globalSetup: ["./tests/api/support/global-setup.ts"],
          testTimeout: 30_000,
          hookTimeout: 60_000,
          fileParallelism: false,
        },
      },
    ],
  },
});
