#!/usr/bin/env bash
# PreToolUse (Bash): block commands that must never run from an agent. Permission deny rules
# match a command prefix only; this also catches them inside `&&` chains and `cd x && ...`.
# Exit 2 = blocked, reason shown to Claude.
cmd=$(jq -r '.tool_input.command // empty')
block() { echo "Blocked by .claude/hooks/guard-git.sh: $1" >&2; exit 2; }
echo "$cmd" | grep -Eq 'git[[:space:]]+push([^|;&]*)[[:space:]](-f|--force|--force-with-lease)([[:space:]]|$)' && block "force push. Open a PR instead."
echo "$cmd" | grep -Eq 'git[[:space:]]+push[^|;&]*[[:space:]](origin[[:space:]]+)?(HEAD:)?(refs/heads/)?main([[:space:]]|$)' && block "push to main. Work on a branch and open a PR."
echo "$cmd" | grep -Eq 'supabase[[:space:]]+(db[[:space:]]+push|link|db[[:space:]]+reset[^|;&]*--linked)' && block "touches a hosted Supabase project. Deploys go through CI (docs/deploy.md)."
echo "$cmd" | grep -Eq '(cat|less|head|tail|source)[[:space:]]+[^|;&]*\.env(\.[a-z]+)?([[:space:]]|$)' && ! echo "$cmd" | grep -q '\.env\.example' && block "reads a .env file. Secrets stay out of the transcript."
exit 0
