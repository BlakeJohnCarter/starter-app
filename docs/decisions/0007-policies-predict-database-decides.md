# 0007 — Policies in code predict; the database decides

**Status:** accepted

The browser calls PostgREST directly, so a check in TypeScript can always be skipped by calling the API with
the same token. RLS, triggers and `private.has_permission()` are the authority (ADR 0001, 0002).

Code still needs to know the rules: to show only the controls a user may use, and to fail early with a clear
403 in edge functions. So `_shared/domain/policies.ts` holds Pundit-style policies: role-only actions call
`allows()` from the matrix in `permissions.ts`; record-aware actions (member removal and role change) add
the rules the database enforces with policies and triggers (leaving, the last owner).

Two copies of a rule are only safe if a test compares them. `tests/api/permission-matrix.test.ts` and
`tests/api/policy-agreement.test.ts` run every rule as every actor against the real database and fail on
any disagreement. Change a rule in SQL and in `policies.ts` in the same PR.

No authorization library: CASL, Casbin, Cerbos and OpenFGA each add a rule store or language beside
Postgres (see `docs/research/authorization-policies.md`). **Revisit** with a Node server, several services
sharing rules, or nested sharing.
