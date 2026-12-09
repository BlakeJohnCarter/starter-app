#!/usr/bin/env bash
# PostToolUse: lint the file Claude just wrote, so architecture rules (max-lines, restricted imports,
# no fetching in effects) are fed back immediately instead of at CI time. Exit 2 = show to Claude.
file=$(jq -r '.tool_input.file_path // empty')
case "$file" in
  *.ts|*.tsx) ;;
  *) exit 0 ;;
esac
cd "$CLAUDE_PROJECT_DIR" || exit 0
[ -f "$file" ] || exit 0
if ! out=$(npx --no-install eslint --max-warnings 0 "$file" 2>&1); then
  echo "$out" >&2
  exit 2
fi
