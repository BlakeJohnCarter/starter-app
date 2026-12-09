import type { WorkspaceInput } from "@domain/notes.ts";
import { supabase } from "@/lib/supabase";
import { unwrap } from "@/lib/errors";

/** Workspaces the caller belongs to, with their role. A security_invoker view: RLS applies. */
export async function listMyWorkspaces() {
  return unwrap(await supabase.from("my_workspaces").select("id, name, role, note_count, created_at").order("name"));
}

export async function getMyWorkspace(id: string) {
  const { data, error } = await supabase.from("my_workspaces").select("id, name, role, note_count, created_at").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** Workspace + owner row in one transaction (database function). */
export async function createWorkspace(input: WorkspaceInput): Promise<string> {
  return unwrap(await supabase.rpc("create_workspace", { name: input.name }));
}
