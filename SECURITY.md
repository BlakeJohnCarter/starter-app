# Security policy

## Reporting a vulnerability

Please report security problems privately, not in a public issue: use GitHub's private vulnerability
reporting on this repository (Security → Report a vulnerability). Include what you found, how to reproduce
it, and what an attacker could do. You will get an answer within 5 working days.

Please don't access other people's data, degrade the service, or run automated scanners against the hosted
app while testing.

## How this codebase is secured

- Target: OWASP ASVS 5.0 Level 2. Every requirement and its proof: `security/asvs-controls.json`
  (`docs/security/controls.md`).
- Rules (remediation windows, keys, logging, data classes): `docs/security/policy.md`.
- What the hosting platforms are responsible for: `docs/compliance/shared-responsibility.md`.
