#!/usr/bin/env bash
# PreToolUse (Bash): block commands that must never run from an agent. The logic is in
# guard-command.mjs (tokenizes every segment of a chain). Exit 2 = blocked, reason shown to Claude.
exec node "$(dirname "$0")/guard-command.mjs"
