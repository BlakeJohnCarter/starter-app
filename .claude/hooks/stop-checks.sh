#!/usr/bin/env bash
# Stop hook: a turn cannot end with a broken tree. Exit 2 sends stderr back to Claude and keeps it working.
# No loop guard of our own: Claude Code caps consecutive Stop-hook continuations at 8 and resets the count
# whenever Claude calls a tool (https://code.claude.com/docs/en/hooks). The old early exit on
# stop_hook_active let the second stop through with checks still red.
cd "$CLAUDE_PROJECT_DIR" || exit 0
input=$(cat)
again=""
case "$input" in *'"stop_hook_active":true'* | *'"stop_hook_active": true'*)
  again="Still failing after your last attempt. Fix the cause, or tell the user plainly what is stuck. Never weaken, skip or delete a test to get past this.
" ;;
esac

git diff --quiet HEAD -- . 2>/dev/null && [ -z "$(git ls-files --others --exclude-standard)" ] && exit 0

block() { printf "%s%s\n" "$again" "$1" >&2; exit 2; }

out=$(npx --no-install tsc -b --noEmit 2>&1) || block "Typecheck fails:
$out"
out=$(node scripts/security/check-migrations.mjs 2>&1) || block "$out"
out=$(node --experimental-strip-types scripts/harness/check-tests-changed.ts --working 2>&1) || block "$out"
out=$(npx --no-install vitest run --project unit --reporter=dot 2>&1) || block "Unit tests fail:
$(echo "$out" | tail -40)"
exit 0
