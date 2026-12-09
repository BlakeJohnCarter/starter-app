#!/usr/bin/env bash
# Stop: do not finish a turn with a broken typecheck or migration rule. Exit 2 = keep working.
cd "$CLAUDE_PROJECT_DIR" || exit 0
input=$(cat)
[ "$(echo "$input" | jq -r '.stop_hook_active')" = "true" ] && exit 0  # avoid loops
git diff --quiet HEAD -- . 2>/dev/null && [ -z "$(git ls-files --others --exclude-standard)" ] && exit 0
if ! out=$(npx --no-install tsc -b --noEmit 2>&1); then printf "Typecheck fails:\n%s\n" "$out" >&2; exit 2; fi
if ! out=$(node scripts/security/check-migrations.mjs 2>&1); then echo "$out" >&2; exit 2; fi
