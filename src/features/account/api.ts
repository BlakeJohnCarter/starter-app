import { supabase } from "@/lib/supabase";
import { unwrap } from "@/lib/errors";

/** Everything the app holds about the caller (NZ Privacy Act, IPP 6). */
export async function exportMyData() {
  return unwrap(await supabase.rpc("export_my_data"));
}

/** Deletes the account in the database, then drops the local session (the user no longer exists). */
export async function deleteMyAccount() {
  unwrap(await supabase.rpc("delete_my_account"));
  await supabase.auth.signOut({ scope: "local" });
}
