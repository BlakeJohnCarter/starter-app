#!/usr/bin/env bash
# Set up a cloud agent sandbox for this repo (issue #11): dependencies, Docker, edge function modules, the local stack.
# Run by .claude/hooks/session-start.sh in the background, or by hand: bash scripts/dev/agent-setup.sh
# Safe to re-run: each step skips itself when already done. The last line of output says what is ready.
set -u
cd "$(dirname "$0")/../.."
mkdir -p logs

# Only into an empty tree: npm ci deletes node_modules first, which would break the agent's own commands.
if [ ! -d node_modules ]; then
  echo "Installing dependencies (npm ci)..."
  npm ci --no-audit --no-fund > logs/npm-ci.log 2>&1 || { echo "FAILED: npm ci (logs/npm-ci.log)"; exit 1; }
elif [ package-lock.json -nt node_modules/.package-lock.json ]; then
  echo "Note: package-lock.json is newer than node_modules. Run npm ci yourself when nothing else is running."
fi

if ! docker info > /dev/null 2>&1; then
  if ! command -v dockerd > /dev/null; then echo "NOT READY: no Docker in this sandbox, so no local stack. Endpoint tests run in CI."; exit 0; fi
  echo "Starting dockerd..."
  sudo_cmd=""; [ "$(id -u)" = 0 ] || sudo_cmd="sudo -n"
  $sudo_cmd nohup dockerd > logs/dockerd.log 2>&1 &
  for _ in $(seq 1 30); do docker info > /dev/null 2>&1 && break; sleep 1; done
  docker info > /dev/null 2>&1 || { echo "FAILED: dockerd did not start (logs/dockerd.log)"; exit 1; }
fi

# Edge functions download npm modules on first start; behind the sandbox TLS proxy they need a head start.
bash scripts/dev/preload-edge-deps.sh || echo "Continuing: edge functions may not start (database only)."

npm run --silent stack
case $? in
  0) echo "READY: database, edge functions and .env.local." ;;
  3) echo "READY (database only): edge functions can't start in this sandbox, so their tests run in CI. See docs/harness.md." ;;
  *) echo "FAILED: the stack did not start (logs/stack.log)"; exit 1 ;;
esac
