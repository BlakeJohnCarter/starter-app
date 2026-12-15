import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

/**
 * Architecture rules are lint ERRORS, so CI blocks them and the PostToolUse hook shows them
 * to the agent the moment a file is saved. See docs/architecture.md.
 */
export default tseslint.config(
  { ignores: ["dist", "node_modules", "src/lib/database.types.ts", "supabase/functions/**/index.ts", "docs/api", "playwright-report", "test-results", "evals/tasks"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: { ecmaVersion: 2022, globals: { ...globals.browser, ...globals.node } },
    plugins: { "react-hooks": reactHooks, "react-refresh": reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["error", { allowConstantExport: true }],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
  {
    // Small components: split before it hurts. A page composes; a component renders one thing.
    files: ["src/**/*.tsx"],
    rules: {
      "max-lines": ["error", { max: 150, skipBlankLines: true, skipComments: true }],
      "max-lines-per-function": ["error", { max: 60, skipBlankLines: true, skipComments: true }],
      complexity: ["error", 12],
    },
  },
  {
    files: ["src/**/*.ts"],
    rules: { "max-lines": ["error", { max: 200, skipBlankLines: true, skipComments: true }] },
  },
  {
    // Data access lives in features/<name>/api.ts. Everything else goes through queries.ts hooks.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/features/*/api.ts", "src/lib/**"],
    rules: {
      "no-restricted-imports": ["error", {
        paths: [
          { name: "@/lib/supabase", message: "Only features/<name>/api.ts may use the Supabase client. Add a function there and a hook in queries.ts." },
          { name: "@supabase/supabase-js", importNames: ["createClient"], message: "There is one client: src/lib/supabase.ts." },
        ],
        patterns: [
          { group: ["**/api", "./api", "../api"], allowTypeImports: true, message: "Components call hooks from queries.ts, not api.ts directly." },
          { group: ["@/features/*/*", "!@/features/*/index"], message: "Import another feature through its index.ts only." },
        ],
      }],
      "no-restricted-syntax": ["error", {
        selector: "CallExpression[callee.name='useEffect'] CallExpression[callee.property.name=/^(from|rpc|invoke)$/]",
        message: "No fetching in useEffect. Use a React Query hook in queries.ts.",
      }],
    },
  },
  {
    // queries.ts is the one non-api file allowed to import ./api.
    files: ["src/features/*/queries.ts", "src/features/auth/session.ts"],
    rules: { "no-restricted-imports": "off" },
  },
  {
    files: ["src/shared/ui/**"],
    rules: { "react-refresh/only-export-components": "off", "max-lines": "off", "max-lines-per-function": "off" },
  },
  {
    files: ["tests/**", "e2e/**", "**/*.test.{ts,tsx}"],
    rules: { "max-lines-per-function": "off", "max-lines": "off" },
  },
);
