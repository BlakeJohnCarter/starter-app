# OWASP and SOC 2 in the harness: research, control map and rollout plan

Written 2026-12-13 by the Claude Code session that built this branch. It answers: what "OWASP and SOC 2
compliant" can mean for this codebase, what was built into the context and harness so agents apply it while
coding, and what is left for people, money and an auditor.

## 1. The short answer

- **OWASP** publishes a testable standard for applications: the Application Security Verification Standard
  (ASVS). This branch adopts **ASVS 5.0 Level 2**, maps all 246 Level 1 and 2 requirements to code, tests,
  providers or named gaps. CI checks that the map is complete, that every piece of evidence still exists
  (a test cited as evidence must be a running test, not a comment or a skipped one) and that the gap count
  does not rise. CI cannot check that a test asserts what the requirement says; that is review. Today:
  43 tested, 42 enforced by code or rules, 34 provided by Supabase/Vercel, 31 documented, 71 not
  applicable, **25 gaps**, each with an issue or rollout phase. A review of PR 36 re-graded five entries
  whose tests asserted something else.
- **SOC 2** is not something code can be. It is a CPA firm's report on an organisation's controls over a
  period. Code covers most of change management (CC8), a large part of access (CC6) and operations (CC7),
  and produces the evidence an auditor samples. Policies, people processes, vendor reviews, a compliance
  platform and the audit itself are separate work and money (section 7).

## 2. Research: what the standards say

| Source | What it is | How it is used here |
|--------|-----------|---------------------|
| OWASP ASVS 5.0.0 (30 May 2025). https://owasp.org/www-project-asvs/ · https://github.com/OWASP/ASVS (tag v5.0.0) | 345 requirements in 17 chapters, levels 1 to 3 (70 / 183 / 92). Level 2 is what "most applications should strive for" | The target. CSV vendored in `security/asvs/` (CC BY-SA 4.0) |
| OWASP Top 10:2025. https://top10.owasp.org/2025/0x00_2025-Introduction/ | Awareness list. New: A03 Software Supply Chain Failures, A10 Mishandling of Exceptional Conditions; SSRF folded into A01 | Cross-check (section 4). Not a standard to "comply" with |
| OWASP Top 10 for Agentic Applications 2026 (9 Dec 2025). https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/ | ASI01 Goal Hijack to ASI10 Rogue Agents | Applies to the coding agents and to the app's MCP server (section 5) |
| OWASP GenAI LLM Top 10 2026. https://genai.owasp.org/resource/owasp-genai-llm-top-10-2026/ (list as summarised by CSA: https://cloudsecurityalliance.org/articles/the-owasp-top-10-for-llm-applications-2026-what-changed-and-why-it-matters) | LLM application risks | Applies once the app calls an LLM; today only via MCP clients |
| AICPA Trust Services Criteria 2017, revised points of focus 2022. https://www.aicpa-cima.com/resources/article/2017-trust-services-criteria-with-revised-points-of-focus-2022 | What SOC 2 tests. The PDF needs a free AICPA account, so this report relies on the landing page and Drata's summary of 2022 changes: https://drata.com/learn/soc-2/trust-services-criteria-revised-points | `docs/compliance/soc2.md` |
| Supabase: https://supabase.com/docs/guides/security/soc-2-compliance · https://supabase.com/docs/guides/deployment/shared-responsibility-model | Supabase holds SOC 2 Type 2; customers own access, RLS, keys, settings, backups choices | `docs/compliance/shared-responsibility.md` |
| Vercel: https://vercel.com/docs/security/shared-responsibility | Customer owns app code, env vars, access, log retention, incident response | Same |
| Claude Code hooks: https://code.claude.com/docs/en/hooks | Stop hook semantics: 8 consecutive continuations cap, reset on tool use | Stop hook fix |
| GitHub Secret Protection / Code Security pricing. https://github.blog/changelog/2025-03-04-introducing-github-secret-protection-and-github-code-security/ | $19 and $30 per active committer per month, on Team plans | Section 6 |

Why Level 2 and not Level 1 or 3: Level 1 is the floor for anything on the internet; the app stores other
people's business data, which is Level 2's description. Level 3 is for high-value targets (banking,
health) and needs things like HSM-backed keys that would cost far more than they protect here.

## 3. What this branch builds (all test-first)

### Harness: gates that run without anyone remembering

| Gate | Where | ASVS / OWASP | Fails when |
|------|-------|--------------|------------|
| Control map check | `npm run security:controls` (in `npm run check` and CI) | All | A requirement is unmapped, evidence moved, a cited test is not a running test, a gap has no owner, or gaps rise above the ratchet |
| Dependency audit with remediation windows | `npm run security:audit` (Security workflow) | V15.1.1, V15.2.1, A03 | A high (30 days) or critical (7 days) advisory has no unexpired exception, an exception is future-dated or malformed, or npm audit produced no report |
| SBOM | Security workflow artifact (CycloneDX) | V15.1.2, A03 | — (evidence) |
| Pinned workflows | `npm run security:workflows` | A03, A08 | An action is not pinned to a commit SHA, a `docker://` image has no sha256 digest, or a workflow has no `permissions:` |
| Red-first | `npm run test:red-first` (CI, PRs) | Test-first rule, issue #15 | No changed unit test runs and fails on the base code. A test file that only fails to load there (it imports a module the PR adds) is inconclusive and does not count |
| Stop hook fix | `.claude/hooks/stop-checks.sh` | — | Typecheck, migration rules and unit tests block every stop while red (Claude Code caps this at 8 in a row and resets on any tool call). The test gate blocks the first stop only, so the agent can still stop to ask a question |
| New semgrep rules | `.semgrep/rules.yml` + fixtures | V15.3.1, V1.3.2, V11.5.1, V16.2.5, V15.3.2, V14.3.3 | `select('*')`, `eval`, `Math.random` on the server, secrets in logs, redirect-following fetch, browser storage |
| Header tests | `scripts/security/headers.test.ts` | V3.4.1–V3.4.6 | HSTS, CSP, nosniff, referrer or frame-ancestors regress |

### Real gaps fixed in the app

| ASVS | Was | Now |
|------|-----|-----|
| V6.2.5 (L1) | Passwords had to contain a letter and a digit (client and Supabase Auth) | Any characters; length only |
| V6.2.8 | Over 72 bytes was silently truncated by bcrypt | Refused with a message. 64 ASCII characters are accepted; 64 non-ASCII characters can exceed 72 bytes, so V6.2.9 stays a gap |
| V6.2.3 (L1) | Password change needed neither the current password nor a recent sign-in | Both required (Supabase Auth config) |
| V4.1.1 (L1) | Edge JSON had no charset | `application/json; charset=utf-8` |
| V14.3.2, V3.4.4 | Edge responses could be cached; no nosniff | `no-store`, `nosniff` on every edge response, CORS preflight included |
| V3.4.3 | CSP lacked `object-src` and allowed `base-uri 'self'` | `object-src 'none'`, `base-uri 'none'` |
| V15.3.2 | The Resend call would follow a redirect with the API key | `redirect: "error"` |
| A03 | Actions on moving tags; semgrep installed unpinned; CI token permissions inherited | SHA-pinned, semgrep pinned, `contents: read` |

### Context: what the agent knows while it codes

- `CLAUDE.md`: one rule (ASVS L2 target; use `secure-change`, then `security-reviewer`).
- `.claude/skills/secure-change/SKILL.md`: change type → ASVS ids → the test or rule that proves them.
- `.claude/agents/security-reviewer.md`: read-only reviewer that checks a diff against the map.
- `docs/security/policy.md`: the written rules ASVS requires (remediation windows, keys, logging, data
  classes, sessions, auth pathways). `docs/security/controls.md` explains the map. `SECURITY.md` for
  reporters.

Design choice: rules become checks wherever possible (lessons.md L9). The skill and reviewer exist for the
judgement calls a rule can't make, such as whether a new RLS policy is right.

## 4. OWASP Top 10:2025 against this codebase

| Risk | Main controls here |
|------|--------------------|
| A01 Broken Access Control (incl. SSRF) | RLS on every table (migration gate), permission matrix tested per role, MCP as caller, no user-supplied URLs fetched |
| A02 Security Misconfiguration | Headers tested, config in repo (`supabase/config.jsonc`, `vercel.json`); hosted settings still manual (section 6) |
| A03 Software Supply Chain Failures | Audit gate, SBOM, Dependabot, pinned actions, pinned MCP server and CLI |
| A04 Cryptographic Failures | No custom crypto; providers' TLS and at-rest encryption; CSPRNG rule |
| A05 Injection | PostgREST parameters, no raw SQL from strings, React escaping, `eval` banned |
| A06 Insecure Design | Access matrix, ADRs, threat-relevant invariants tested (last owner, invitation consent) |
| A07 Authentication Failures | ASVS password rules, Supabase Auth limits; MFA, breached-password check and session timeouts are gaps |
| A08 Software or Data Integrity Failures | Pinned actions, production deploy needs approval; branch protection not enforced yet (#7) |
| A09 Security Logging and Alerting Failures | Request-id JSON logs, audit log, Sentry; no log drain or alerting yet |
| A10 Mishandling of Exceptional Conditions | `withHandler` generic 500s, rate-limit failure is a 500 not a pass, RLS default deny |

## 5. Agentic and LLM risks

| Risk | Where it bites | Control here | Open |
|------|---------------|--------------|------|
| ASI01 Goal hijack / LLM01 Prompt injection | Agents read issues, PR comments, web pages | Skill and reviewer say external text is data; hooks and CI don't trust the agent | No automated detection; rely on gates |
| ASI02 Tool misuse | Agent runs shell commands | PreToolUse guard and deny list (prefix match, so guard rails, not security) | Server-side branch protection (#7) |
| ASI03 Identity and privilege abuse | App's MCP server; CI tokens | MCP acts as the caller with RLS; `contents: read` tokens | — |
| ASI04 Agentic supply chain | MCP servers, actions, skills | Playwright MCP pinned; actions pinned by SHA | Review new MCP servers like dependencies |
| ASI05 Unexpected code execution | Agent-written code | Test-first + red-first, `eval` banned, CI before merge | — |
| ASI06 Memory and context poisoning | Agent memory and repo docs | Memory guard (PR #6); docs reviewed in PRs | — |
| LLM02 Sensitive information disclosure | MCP results | MCP returns only what RLS lets the caller read | — |
| LLM06 Unbounded consumption | MCP tool calls | Rate limits | — |

## 6. Rollout plan

**Phase 1: this PR.** Gates, map, fixes, skill, reviewer, docs. Merge after PR #3 and PR #5. CI is the
proof for the endpoint and browser tests (Docker isn't available in this session).

**Phase 2: hosted settings and plan (a week, mostly Blake, mostly clicks).** Closes 11 gaps.
1. Supabase Pro: leaked password protection (V6.2.4, V6.2.12), session inactivity 7 days and lifetime
   30 days (V7.3.1, V7.3.2), PITR, longer log retention.
2. Supabase: confirm pg_graphql is off or introspection disabled (V4.3.1, V4.3.2); check whether the REST
   API serves its OpenAPI description to the publishable key and restrict it (V13.4.5); enforce SSL;
   turn on connection logging; turn on CAPTCHA before public sign-ups; run Security Advisor.
3. A log drain with alerting from Supabase and Vercel (V16.4.3).
4. GitHub Team or Pro so branch protection binds (#7); turn on private vulnerability reporting; consider
   Secret Protection and Code Security.
5. MFA on every admin account: Google, GitHub, Supabase, Vercel, Sentry, Resend.
6. Tests for three entries re-graded in review: URL encoding and http(s)-only links (V1.2.2), a rolled-back
   failure inside account deletion (V2.3.3), a safe `Content-Disposition` filename on download (V5.4.1).

**Phase 3: features (2 to 4 weeks of agent work).** Closes 11 gaps. Change and reset password screens
with "sign out other devices" (#24: V6.2.2, V6.4.3, V7.4.3); TOTP MFA (V6.3.3); session list (V7.5.2);
shorter access token or session check for sign-out (V7.4.1); context word list via an Auth password hook
(V6.1.2, V6.2.11); rate limits on note and workspace creation (V2.4.1); content sniffing for uploads
(V5.2.2); logging RLS denials (V16.3.2).

**Phase 4: before customers who ask for SOC 2.** Malware scanning (V5.4.3), egress control (V13.2.5),
passwords of 64 non-ASCII characters (V6.2.9: needs pre-hashing or a provider change, as bcrypt reads 72 bytes),
written policies, a compliance platform, a pentest, then Type 1 and Type 2 (section 7).

Each closed gap: change the entry to `tested` or `enforced`, add evidence, lower `ratchet.gaps`.

## 7. What a real SOC 2 costs

Illustrative ranges from Scrut (updated August 2026, USD): https://www.scrut.io/post/cost-of-soc-2-audit

| Item | Range |
|------|-------|
| Readiness assessment | $5k–15k |
| Compliance automation platform | $10k–30k per year |
| Penetration test | $10k–20k |
| Type 1 audit fee | $5k–25k (all-in Type 1 $15k–40k) |
| Type 2 audit fee | $7k–50k (all-in Type 2 $30k–80k) |
| Internal time | $5k–30k |

For a very small company on this stack, a realistic first year is roughly **$25k–60k** (platform +
pentest + Type 1, then Type 2 over 3 to 6 months), most of it external fees. That figure is my estimate
from the ranges above, not a quote. Cheaper first step: ASVS L2 evidence plus the providers' SOC 2 reports
answer many customer security questionnaires without an audit.

## 8. What is left for Blake

- Decide the SOC 2 scope and timing (Security plus Confidentiality is the usual first scope).
- Phase 2 settings and plan upgrades (Supabase Pro, GitHub Team or Pro).
- Confirm the 5-working-day reply promise in `SECURITY.md`, and enable private vulnerability reporting.
- Approve the policies when written (CC1, CC2, CC5 need a named owner and dates).
- Pick a compliance platform and an auditor when a customer asks.

## 9. What this run cost (estimate)

No usage figure was available to this session, so this is an **estimate**: one context compaction, about
30 minutes of active work after it, research across about 20 sources, 36 files changed. By comparison
with the PR #3 run in `docs/reports/audit-run-report.md` (measured $19.03 for a similar-length session),
this run likely cost **$15–30**. The coordinator's usage page has the real number.

## 10. Limits of this work

- `tests/api` and Playwright did not run here; CI runs them on the PR.
- The control map is my reading of each requirement. CI checks that evidence exists and that cited tests
  run, not that they assert the requirement. Every status is a claim a reviewer or auditor should sample;
  the PR 36 review sampled 18 `tested` entries and five were re-graded. `V5.4.2`, `V7.4.2` and `V16.3.3`
  are marked partial in their `how`.
- The LLM Top 10 2026 list comes from a secondary source; the OWASP page itself could not be read in full.
