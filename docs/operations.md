# Operations: backups, restore, scheduled jobs, incidents

## Backups and restore

| Plan | What Supabase gives you |
|------|-------------------------|
| Free | No usable backups. Do not run production on it |
| Pro | Daily backups, 7 days |
| Pro + PITR add-on | Restore to any second in the retention window |

Decision for production: **[Pro + PITR, 7 days]**. Storage objects are **not** in database backups.

Restore drill (do it once before launch, then every quarter, and write the date here):

1. Dashboard → Database → Backups → restore to a **new** project (never over production first).
2. `supabase link` to the restored project **from a laptop**, not from an agent (the agent hooks block it).
3. Point a Preview deployment at it and run the e2e suite against it manually.
4. Record how long it took. That is your real recovery time.

Last drill: [never].

## Scheduled jobs

| Job | Why | How |
|-----|-----|-----|
| `attachments-cleanup` | Remove files whose rows were deleted | `pg_cron` + `pg_net`, every 10 minutes (below) |
| Purge old invitations | IPP 9 | `delete from public.invitations where coalesce(accepted_at, expires_at) < now() - interval '90 days';` daily |
| Purge audit log | IPP 9 | `delete from public.audit_log where at < now() - interval '12 months';` daily |
| Purge rate-limit rows | Housekeeping (each call already trims the caller's expired rows) | `delete from public.rate_limits where window_start < now() - interval '1 day';` daily |
| Orphaned files sweep | Upload succeeded, row insert failed | Weekly: list objects in `attachments` with no `note_attachments.object_path`; queue them |

Schedule `attachments-cleanup` per environment in the SQL editor (keeps the service key in Vault, not in a migration):

```sql
select vault.create_secret('<service role key>', 'service_role_key');
select cron.schedule('attachments-cleanup', '*/10 * * * *', $$
  select net.http_post(
    url := 'https://<project-ref>.supabase.co/functions/v1/attachments-cleanup',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key'))
  );
$$);
```

## Logs and errors

- Every edge function response has an `x-request-id` header and logs one JSON line with the same id
  (`withHandler` in `_shared/http.ts`). Search by it in Dashboard → Edge Functions → Logs.
- Browser errors go to Sentry when `VITE_SENTRY_DSN` is set (Vercel env var). Route crashes show a fallback
  page (`src/app/RouteError.tsx`) and are reported.
- Add an uptime check on the production URL and on `/functions/v1/mcp` (expects 401).

## Incidents

1. Contain: revoke keys (Dashboard → API keys), disable the affected function, or pause sign-ups.
2. Find scope: `audit_log`, edge function logs by request id, Supabase Auth logs.
3. If personal information may have been seen by someone who should not have: assess serious harm. If likely,
   notify the Privacy Commissioner (NotifyUs) and affected people as soon as practicable (`docs/privacy.md`).
4. Fix with a test that would have caught it, through a normal PR.
5. Write what happened and the date here.
