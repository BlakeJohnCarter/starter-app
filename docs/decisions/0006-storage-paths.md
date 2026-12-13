# 0006 — File storage: the path is the permission

**Status:** accepted

## Decision

- One private bucket, `attachments`. No public URLs; downloads use short-lived signed URLs.
- Object path: `<workspace_id>/<note_id>/<random id>-<safe name>`. Storage policies parse the first two
  segments, check the note belongs to that workspace, and call `private.has_permission()`. Access never
  depends on a row a user can edit, so nobody can point a record at another workspace's file.
- `note_attachments` rows record metadata. A CHECK constraint forces `object_path` to start with the row's own
  `workspace_id/note_id/`, and a composite FK `(note_id, workspace_id)` stops the two disagreeing.
- No UPDATE grant (a file never moves) and no storage UPDATE policy (no overwrite or upsert).
- Users never delete objects. Deleting a row, a note or a workspace queues the object in
  `storage_deletion_queue`; the `attachments-cleanup` edge function removes it with the service role.
  Rows are the source of truth, and a cascade can never leave a file nobody can find.
- Bucket limits (10 MB, allowed types) are enforced by Storage and repeated in `@domain/attachments.ts`
  for a friendly error.
- Admins get no `attachments.*` permission: support needs metadata, not the contents of people's files.

## Consequences

- Upload is two steps (object, then row). If the row insert fails, the object is orphaned. The weekly sweep in
  `docs/operations.md` finds objects with no row.
- `attachments-cleanup` must be scheduled per environment (`docs/operations.md`).
- Proven by `tests/api/attachments.test.ts`, the `attachments.*` cells in `permission-matrix.test.ts`,
  and `e2e/attachments.spec.ts`.
