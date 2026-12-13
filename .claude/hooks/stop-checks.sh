#!/usr/bin/env bash
# Stop hook: a turn cannot end with a broken tree. Exit 2 sends stderr back to Claude and keeps it working.
# Typecheck, migration rules and unit tests block every stop while they are red: Claude Code caps consecutive
# Stop-hook continuations at 8 and resets the count whenever Claude calls a tool
# (https://code.claude.com/docs/en/hooks), so a broken tree is fixed or reported, never left silently.
# The test gate is different: production code with no test can be a question for the user, a config-only
# change, or work in progress. It blocks the first stop; a second stop in a row goes through with a warning,
# so Claude can stop to ask. TEST_GATE_SKIP=1 skips the test gate (CI sets it from the no-test-needed label).
cd "$CLAUDE_PROJECT_DIR" || exit 0
input=$(cat)
again=""
case "$input" in *'"stop_hook_active":true'* | *'"stop_hook_active": true'*)
  again="Still failing after your last attempt. Fix the cause, or tell the user plainly what is stuck. Never weaken, skip or delete a test to get past this.
" ;;
esac

# Nothing to check only when the branch has no changes since it left main, committed or not.
# (Checking only uncommitted work let committed production code skip the gate.)
base=$(git merge-base origin/main HEAD 2>/dev/null || echo HEAD)
git diff --quiet "$base" -- . 2>/dev/null && [ -z "$(git ls-files --others --exclude-standard)" ] && exit 0

block() { printf "%s%s\n" "$again" "$1" >&2; exit 2; }

out=$(npx --no-install tsc -b --noEmit 2>&1) || block "Typecheck fails:
$out"
out=$(node scripts/security/check-migrations.mjs 2>&1) || block "$out"
out=$(npx --no-install vitest run --project unit --reporter=dot 2>&1) || block "Unit tests fail:
$(echo "$out" | tail -40)"
# Generated files (issue #14): when the branch touches their inputs, regenerate and compare here instead of
# finding out in CI. Stale blocks every stop (the check already regenerated them: commit). No stack blocks the
# first stop only, like the test gate, so Claude can stop and say no stack can run here.
out=$(node --experimental-strip-types scripts/dev/gen.ts --check --if-affected "$base" 2>&1)
case $? in
  1) block "$out" ;;
  3) if [ -z "$again" ]; then block "$out"; fi
     printf "Stopping with generated files unchecked (no local stack):\n%s\n" "$out" >&2 ;;
esac
if ! out=$(node --experimental-strip-types scripts/harness/check-tests-changed.ts --working 2>&1); then
  [ -z "$again" ] && block "$out"
  # Second stop in a row: let it through, and say so where the user sees it.
  printf '{"systemMessage": "Stopped with production code changed but without a test changing. Ask for a failing test first, or set the no-test-needed label if none can apply."}\n'
  printf "Stopping without a test changing (test gate still red):\n%s\n" "$out" >&2
fi
exit 0
