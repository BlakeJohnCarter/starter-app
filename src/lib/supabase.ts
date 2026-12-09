/**
 * The ONE Supabase client. ESLint only lets `src/features/<name>/api.ts` import this file:
 * components never talk to the database directly.
 */
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { env } from "./env";

export const supabase = createClient<Database>(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
});

export type { Database };
