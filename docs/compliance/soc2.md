# SOC 2: what this codebase can and cannot do

SOC 2 is an attestation report a licensed CPA firm writes about an **organisation**: its controls over a
system, judged against the AICPA Trust Services Criteria (2017, revised points of focus 2022). A Type 1
report looks at the design of controls on one date; a Type 2 report tests that they operated over a period,
usually 3 to 12 months. Code cannot be "SOC 2 compliant" by itself. What code can do is make many controls
automatic and leave an evidence trail an auditor can sample, so the audit is cheaper and the controls
actually run.

Sources: AICPA Trust Services Criteria (https://www.aicpa-cima.com/resources/article/2017-trust-services-criteria-with-revised-points-of-focus-2022;
the full PDF needs a free AICPA account), summary of the 2022 changes (https://drata.com/learn/soc-2/trust-services-criteria-revised-points).

## Scope to choose

- **Security** (the common criteria, CC1 to CC9): always in scope.
- **Confidentiality**: add when customers store business data in notes and files. Likely yes.
- **Availability**: add when customers need uptime commitments. Later.
- **Processing Integrity, Privacy**: only if a customer asks.

## Common criteria: who carries each

Legend: **Code** = this repo enforces it and CI keeps the evidence. **Process** = a written policy and a
habit, often helped by a compliance platform. **Auditor** = only the CPA firm's testing produces it.

| Criteria | What it asks | Code (in this repo) | Process and tools (Blake / the company) |
|----------|--------------|---------------------|-----------------------------------------|
| CC1 Control environment | Integrity, oversight, structure, competence, accountability | — | Code of conduct, org chart, roles, background checks, security training, annual review by leadership |
| CC2 Communication | Security information reaches staff and customers | `SECURITY.md`, `docs/security/policy.md`, `docs/privacy.md` | Publish a security page and terms; tell customers about changes and incidents |
| CC3 Risk assessment | Identify and assess risks, including fraud and change | ASVS control map shows technical risk and its gaps (`security/asvs-controls.json`) | Yearly risk register and assessment, signed off |
| CC4 Monitoring | Controls are checked and failures fixed | CI runs every control check on every PR; the gap ratchet stops regression | Quarterly control review; track exceptions to closure |
| CC5 Control activities | Policies and procedures put controls into practice | Policies as code: CLAUDE.md rules, hooks, semgrep, migration gate, test-first and red-first gates | Approve and date the policy set; review yearly |
| CC6 Logical and physical access | Least privilege, authentication, provisioning and removal, encryption, malware | RLS and the access matrix (tested per role), MCP as caller, secrets out of code (gitleaks), least-privilege CI tokens, TLS and encryption via providers | MFA on Google, GitHub, Supabase, Vercel, Sentry, Resend; quarterly access reviews; offboarding checklist; laptop encryption and screen lock; provider data centres cover physical security |
| CC7 System operations | Detect vulnerabilities and incidents, respond, recover | Dependency audit with remediation windows, SBOM, SAST, secret scanning, request-id logging, Sentry, incident steps in `docs/operations.md` | Log drain with alerts, on-call, incident drills, yearly pentest, tested restores |
| CC8 Change management | Changes are authorised, tested, approved, and tracked | PRs only, CI gates, test-first and red-first, CODEOWNERS on access and schema, deploy by workflow with production approval | **Branch protection** so the rules bind (needs GitHub Team or Pro on a private repo, issue #7); keep PR history; emergency-change procedure |
| CC9 Risk mitigation | Business disruption and vendor risk | Provider list and shared-responsibility split (`docs/compliance/shared-responsibility.md`) | Vendor reviews (collect Supabase's, Vercel's, GitHub's SOC 2 reports yearly), business continuity plan, insurance |

## Optional categories

| Category | Code helps with | Process |
|----------|-----------------|---------|
| Confidentiality (C1) | Private storage, RLS, data classes in the policy, deletion on request | Retention schedule, customer data deletion at contract end, NDAs |
| Availability (A1) | Backups and PITR via Supabase, Vercel rollbacks | Capacity monitoring, uptime targets, restore tests, DR plan |
| Privacy (P1–P8) | Export and deletion built in (`docs/privacy.md`) | Privacy notice, consent records, requests log |

## Evidence the auditor will sample, and where it comes from

| Evidence | Source |
|----------|--------|
| Every production change went through review and passing checks | GitHub PRs, CI runs, branch protection settings |
| Access is least privilege and reviewed | Supabase, Vercel, GitHub member lists (screenshots or API exports), quarterly review records |
| Vulnerabilities are found and fixed in time | Security workflow runs, `security/audit-exceptions.json` history, Dependabot PRs |
| Incidents are handled | Incident tickets and the log in `docs/operations.md` |
| Backups work | Restore test records |
| Vendors are reviewed | Vendors' SOC 2 reports and the review notes |

A compliance platform (Vanta, Drata, Secureframe and others) collects most of this automatically from
GitHub, Supabase, Vercel and Google Workspace, and supplies policy templates. Cost and rollout are in
`docs/reports/owasp-soc2-harness.md`.
