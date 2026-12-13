# The ASVS control map

`security/asvs-controls.json` lists every OWASP ASVS 5.0 requirement at Levels 1 and 2 (246 of them;
chapter V17 WebRTC is excluded because the product has none) and says, for each one, how this repo meets
it and where the evidence is. The official requirement text is vendored in `security/asvs/` so the check runs
offline and a typo in an id fails.

`npm run security:controls` (part of `npm run check` and CI) fails when:

- an in-scope requirement has no entry;
- an id is not in ASVS 5.0.0;
- evidence names a file that no longer exists, or text (a rule id or heading) that is no longer in that
  file. Evidence is `path` or `path#text`. In a test file the text must be part of the title of a test that
  runs: a comment, `it.skip` or `it.todo` does not count;
- a `tested`, `enforced`, `provider` or `documented` entry has no evidence, or any entry has no `how`;
- a `gap` has neither a GitHub issue nor a rollout phase;
- the number of gaps differs from `ratchet.gaps`. Close a gap, lower the number. It can't creep back up.

## Statuses

| Status | Meaning | Evidence |
|--------|---------|----------|
| `tested` | An automated test fails if this breaks | The test file and title |
| `enforced` | Code or config makes it true, guarded by a CI rule where one fits (semgrep, migration gate, workflow check) | The rule or the line |
| `provider` | Supabase, Vercel or GitHub does it for us | A section of `docs/compliance/shared-responsibility.md` |
| `documented` | A written rule or design a reviewer checks | A section of `docs/security/policy.md` or another doc |
| `na` | Doesn't apply, or met because the feature doesn't exist | The `how` says why |
| `gap` | Not met yet | An issue number or rollout phase |

Rename a test that is evidence and the check tells you which entry to update, so the links can't rot and
an auditor can follow every claim to a file. What the check can't do is tell whether the test asserts what
the requirement asks: that is review. When a test only covers part of a requirement, say "Partial" in
`how`, or make it a gap.

## Updating it

Change an entry in the same PR as the code. The `secure-change` skill (`.claude/skills/secure-change/`)
says which requirements each kind of change touches. When ASVS publishes a new version, vendor its CSV,
point `check-controls.ts` at it and let the check list what moved.
