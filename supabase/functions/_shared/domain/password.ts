import { z } from "zod";

/** Same policy as Supabase Auth (supabase/config.jsonc); a test fails if they drift. */
export const PASSWORD_MIN = 10;

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `At least ${PASSWORD_MIN} characters`)
  .regex(/[A-Za-z]/, "Include a letter")
  .regex(/\d/, "Include a digit");
