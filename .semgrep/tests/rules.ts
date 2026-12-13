// Fixture for `semgrep --test`: each `ruleid:` line must match, each `ok:` line must not.
interface Query {
  select(columns: string): Query;
  eq(column: string, value: string): Query;
  like(column: string, pattern: string): Query;
  ilike(column: string, pattern: string): Query;
  or(filters: string): Query;
  filter(column: string, operator: string, value: string): Query;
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
// ruleid: identity-like-in-filter-string
db.from("profiles").select("id").or(`email.ilike.%${q}%,name.ilike.%${q}%`);
// ruleid: identity-like-in-filter-string
db.from("workspace_members").filter("user_id", "like", q);
// ok: identity-like-in-filter-string
db.from("notes").select("id").or(`title.ilike.%${q}%,body.ilike.%${q}%`);
