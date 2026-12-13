// Fixture for `semgrep --test` (security rules): each `ruleid:` line must match, each `ok:` line must not.
interface Query {
  select(columns?: string): Query;
  insert(row: object): Query;
}
declare const db: { from(table: string): Query };
declare function log(level: string, event: string, fields?: Record<string, unknown>): void;
declare const input: string;
declare const user: { email: string; id: string };

// ruleid: select-all-columns
db.from("notes").select("*");
// ruleid: select-all-columns
db.from("notes").insert({ title: "a" }).select();
// ok: select-all-columns
db.from("notes").select("id, title");

// ruleid: dynamic-code-execution
eval(input);
// ruleid: dynamic-code-execution
new Function("a", input);
// ruleid: dynamic-code-execution
setTimeout("doThing()", 10);
// ok: dynamic-code-execution
setTimeout(() => input, 10);

// ruleid: insecure-random-on-server
const token = Math.random().toString(36);
// ok: insecure-random-on-server
const safe = crypto.randomUUID();

// ruleid: sensitive-field-in-log
log("info", "invite_sent", { email: user.email });
// ruleid: sensitive-field-in-log
log("warn", "login", { requestId: "r", access_token: input });
// ruleid: sensitive-field-in-log
console.error("failed", { password: input });
// ok: sensitive-field-in-log
log("info", "invite_sent", { userId: user.id, count: 1 });

export { token, safe };

declare const url: string;
// ruleid: outbound-fetch-follows-redirects
fetch("https://api.example.com/send", { method: "POST" });
// ruleid: outbound-fetch-follows-redirects
fetch(url);
// ok: outbound-fetch-follows-redirects
fetch("https://api.example.com/send", { method: "POST", redirect: "error" });

// ruleid: browser-storage
localStorage.setItem("draft", input);
// ruleid: browser-storage
sessionStorage.getItem("x");
