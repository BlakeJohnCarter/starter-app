// POST (service role only) -> removes storage objects whose attachment rows were deleted.
// Users never delete storage objects themselves (no DELETE policy): deleting a row or a note queues
// the object in storage_deletion_queue, and this job empties the queue. Run it on a schedule
// (pg_cron + pg_net, see docs/operations.md) or by hand.
import { ATTACHMENTS_BUCKET } from "../_shared/domain/attachments.ts";
import { fail, log, ok, safeEqual, withHandler } from "../_shared/http.ts";
import { serviceClient } from "../_shared/supabase.ts";

const BATCH = 100;

Deno.serve(withHandler("attachments-cleanup", async (req, { requestId }) => {
  if (req.method !== "POST") return fail(405, "Method not allowed", "method_not_allowed");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!key || !safeEqual(req.headers.get("Authorization") ?? "", `Bearer ${key}`)) {
    return fail(403, "Service role only", "forbidden");
  }

  const admin = serviceClient();
  const { data: queued, error } = await admin.from("storage_deletion_queue")
    .select("id, object_path").eq("bucket_id", ATTACHMENTS_BUCKET).order("id").limit(BATCH);
  if (error) throw new Error(error.message);
  if (!queued?.length) return ok({ removed: 0 });

  const { error: removeError } = await admin.storage.from(ATTACHMENTS_BUCKET).remove(queued.map((q) => q.object_path));
  if (removeError) throw new Error(removeError.message);
  await admin.from("storage_deletion_queue").delete().in("id", queued.map((q) => q.id));

  log("info", "attachments_removed", { requestId, count: queued.length });
  return ok({ removed: queued.length });
}));
