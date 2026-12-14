# Source of this skill

Vendored, unchanged, from https://github.com/cloudflare/security-audit-skill (directory `skills/security-audit`).

- Commit: `b76cf16b6b6b9d386f37ca15dbc8b4d292c9a7f6` (9 Dec 2026)
- Licence: MIT, see `LICENSE` in this directory.
- Not vendored: the repository's `bench/` directory (benchmark cases and Python runner).

## What was checked before adding it (14 Dec 2026)

- The scripts are Node with no dependencies. They run only `git` and `tar` as child processes, with fixed arguments.
- The only network use is `deps/scan-deps.cjs` (OSV advisories and package registries). It exits without
  `--yes`. The weekly workflow does not run it; `npm run security:audit` already covers advisories.
- The reviewer agents get read, grep and glob only (`delegate/run-agents.cjs --harness claude`): no shell,
  no writes, no network, no MCP servers.
- No instructions in the Markdown files ask an agent to act outside the audit.

## How this repo uses it

- `.github/workflows/security-audit.yml` runs the unit review, the second check and the cross-unit pass weekly.
  It skips with a notice when the `ANTHROPIC_API_KEY` secret is not set.
- For one change, keep using the `secure-change` skill and the `security-reviewer` agent (see `CLAUDE.md`).

## Updating

Copy `skills/security-audit` from a newer commit over this directory, keep this file and `LICENSE`, update the
commit above, and read the diff of every `.cjs` file for new child processes or network calls.
