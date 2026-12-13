#!/usr/bin/env bash
# Stop: do not finish a turn with broken types, a broken migration rule, failing unit tests, or
# production code changed without a test (test-first, CLAUDE.md). Exit 2 = keep working.
cd "$CLAUDE_PROJECT_DIR" || exit 0
input=$(cat)
[ "$(echo "$input" | jq -r '.stop_hook_active')" = "true" ] && exit 0  # avoid loops
# Nothing to check only when the branch has no changes since it left main, committed or not.
# (Checking only uncommitted work let committed production code skip the gate.)
base=$(git merge-base origin/main HEAD 2>/dev/null || echo HEAD)
git diff --quiet "$base" -- . 2>/dev/null && [ -z "$(git ls-files --others --exclude-standard)" ] && exit 0
if ! out=$(npx --no-install tsc -b --noEmit 2>&1); then printf "Typecheck fails:\n%s\n" "$out" >&2; exit 2; fi
if ! out=$(node scripts/security/check-migrations.mjs 2>&1); then echo "$out" >&2; exit 2; fi
if ! out=$(node --experimental-strip-types scripts/harness/check-tests-changed.ts --working 2>&1); then echo "$out" >&2; exit 2; fi
if ! out=$(npx --no-install vitest run --project unit --reporter=dot 2>&1); then printf "Unit tests fail:\n%s\n" "$(echo "$out" | tail -40)" >&2; exit 2; fi
exit 0
