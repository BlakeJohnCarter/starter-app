import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { unwrap } from "@/lib/errors";

export interface Credentials {
  email: string;
  password: string;
}

export async function signIn({ email, password }: Credentials) {
  return unwrap(await supabase.auth.signInWithPassword({ email, password }));
}

export async function signUp({ email, password }: Credentials) {
  return unwrap(await supabase.auth.signUp({ email, password }));
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function getSession(): Promise<Session | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

export function onSessionChange(callback: (session: Session | null) => void) {
  const { data } = supabase.auth.onAuthStateChange((_event, session) => callback(session));
  return () => data.subscription.unsubscribe();
}

/** App-wide roles (e.g. admin). RLS only returns the caller's own rows. */
export async function listMyAppRoles() {
  const rows = unwrap(await supabase.from("user_roles").select("role"));
  return rows.map((r) => r.role);
}
