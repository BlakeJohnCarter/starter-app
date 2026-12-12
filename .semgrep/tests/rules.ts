// Fixture for `semgrep --test`: each `ruleid:` line must match, each `ok:` line must not.
interface Query {
  select(columns: string): Query;
  eq(column: string, value: string): Query;
  like(column: string, pattern: string): Query;
  ilike(column: string, pattern: string): Query;
}
declare const db: { from(table: string): Query };
declare const email: string;
declare const q: string;

// ruleid: identity-compared-with-like
db.from("profiles").select("id").ilike("email", email);
// ruleid: identity-compared-with-like
db.from("workspace_members").like("user_id", q);
// ok: identity-compared-with-like
db.from("profiles").select("id").eq("email", email.toLowerCase());
// ok: identity-compared-with-like
db.from("notes").ilike("title", `%${q}%`);
