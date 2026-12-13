import { z } from "zod";

/**
 * Same policy as Supabase Auth (supabase/config.jsonc); a test fails if they drift.
 * OWASP ASVS 5.0: at least 10 characters (V6.2.1), no composition rules (V6.2.5), any printable
 * character including spaces and Unicode (V6.2.6), never trimmed or changed (V6.2.8), at least 64
 * allowed (V6.2.9). The 72-byte cap is bcrypt's limit in Supabase Auth: longer input is silently cut.
 */
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX_BYTES = 72;

const bytes = (s: string) => new TextEncoder().encode(s).length;

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `At least ${PASSWORD_MIN} characters`)
  .refine((s) => bytes(s) <= PASSWORD_MAX_BYTES, "Too long for a password");
