/// <reference types="vitest/config" />
import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@domain": fileURLToPath(new URL("./supabase/functions/_shared/domain", import.meta.url)),
    },
  },
  server: { port: 5173 },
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
