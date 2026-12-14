#!/usr/bin/env bash
# SessionStart hook (issue #11): in a cloud agent session (CLAUDE_CODE_REMOTE=true), start Docker and the local
# stack in the background, so endpoint tests and `npm run gen` work without a CI round trip. The session doesn't
# wait for it (a cold start pulls ~5 GB of images and takes about 5 minutes). On a laptop it does nothing.
# AGENT_SETUP=0 turns it off; AGENT_SETUP_CMD overrides the command (tests).
[ "$CLAUDE_CODE_REMOTE" = "true" ] || exit 0
[ "$AGENT_SETUP" = "0" ] && exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 0
mkdir -p logs
cmd=${AGENT_SETUP_CMD:-"bash scripts/dev/agent-setup.sh"}
nohup bash -c "$cmd" > logs/agent-setup.log 2>&1 < /dev/null &
echo "Starting the local stack in the background (logs/agent-setup.log; the last line says when it is ready). Endpoint tests and npm run gen need it."
exit 0
