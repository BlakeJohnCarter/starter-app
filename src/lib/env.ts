import { z } from "zod";

/** Validated once at startup, so a missing variable fails loudly instead of as a 401 later. */
const schema = z.object({
  VITE_SUPABASE_URL: z.url(),
  VITE_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
});

export const env = schema.parse(import.meta.env);
