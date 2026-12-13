# Shared responsibility: what the platforms do, and what stays ours

This app runs on Supabase (database, auth, storage, edge functions), Vercel (frontend hosting) and GitHub
(code, CI). Each publishes what it secures and what it leaves to customers. ASVS controls marked
`provider` in `security/asvs-controls.json` point at a section here. A provider's SOC 2 report covers the
provider, not us: an auditor will ask for their reports (vendor review) and for evidence of our half.

Sources:
- Supabase shared responsibility model: https://supabase.com/docs/guides/deployment/shared-responsibility-model
- Supabase SOC 2: https://supabase.com/docs/guides/security/soc-2-compliance (Type 2; report available on Team and Enterprise plans)
- Vercel shared responsibility: https://vercel.com/docs/security/shared-responsibility
- GitHub security features: https://docs.github.com/en/code-security

## TLS and transport

Vercel and Supabase terminate TLS with publicly trusted certificates, negotiate modern TLS versions, and
pick the cipher suites (not configurable by us). All app traffic is HTTPS or WSS; the browser cannot fall back to HTTP because of
HSTS (`vercel.json`). Ours: enable Supabase's "Enforce SSL on incoming connections" for direct database
connections, and never ship an `http://` URL in config.

## Encryption at rest

Supabase encrypts databases, backups and Storage at rest; Vercel encrypts its build and environment
storage. Ours: nothing extra today. Field-level encryption would be ours if we store something more
sensitive than notes (health, payment data).

## Passwords and sign-in

Supabase Auth (GoTrue) hashes passwords with bcrypt, issues and signs JWTs with keys it manages, runs
refresh-token rotation and reuse detection, sends sign-up and reset emails, and enforces per-IP rate
limits. Ours: the settings in `supabase/config.jsonc` and the hosted dashboard (password policy, leaked
password protection, MFA, CAPTCHA, session limits, email confirmation). An admin can end every session of a
user by banning or deleting them in the dashboard or through the Auth admin API.

## Token validation

PostgREST, Storage and the edge-function gateway verify the JWT signature, algorithm and expiry before
our code runs, using keys Supabase manages. Ours: functions with `verify_jwt = false` (the MCP server)
must verify the token themselves; `tests/api/mcp.test.ts` checks a request without a token is refused.

## OAuth and OpenID

We are not an OAuth authorization server or an OpenID provider, and the browser app uses no external
identity provider. Supabase Auth is the identity provider. If social sign-in is added, the Supabase Auth
OAuth client implementation (PKCE, state, nonce) is Supabase's; the provider list and redirect allowlist
(`auth.additional_redirect_urls`) are ours.

## Runtime and infrastructure

Postgres, PostgREST, GoTrue, Storage, the Deno edge runtime and Vercel's edge network are run and patched by
the providers, including HTTP parsing, request smuggling defences, memory safety of the runtimes, and
network isolation between services. Ours: the versions we pin (Supabase CLI, Node in `.nvmrc`), our
dependencies, and our function code.

## Backups and availability

Supabase takes daily backups (retention by plan); point-in-time recovery is a paid add-on. Vercel keeps
every deployment and can roll back instantly. Ours: choose the plan, test a restore (see
`docs/operations.md`), and set uptime checks.

## Logs

Supabase keeps API, Auth, Postgres and function logs for a plan-dependent number of days and they cannot be
edited by app users. Vercel keeps runtime logs briefly. Ours: ship logs to a drain with longer retention
if an audit needs a year of history, and decide who can read them.

## Access to the platforms

Ours entirely: who has accounts on Supabase, Vercel and GitHub, with MFA on each, least-privilege roles,
and removal when someone leaves. This is a SOC 2 CC6 control the code cannot enforce.
