#!/usr/bin/env bash
# Preload the edge functions' npm modules into the local edge runtime's Deno cache (issue #11).
# Why: in cloud agent sandboxes a TLS proxy re-signs registry.npmjs.org, and the edge runtime container
# rejects that certificate (UnknownIssuer) and ignores DENO_CERT. A host-side Deno that does trust the
# proxy's CA fills the same cache volume first, so the runtime never has to download anything.
# Run by scripts/dev/agent-setup.sh, or by hand. Does nothing where no TLS proxy is in the way.
set -u
cd "$(dirname "$0")/../.."
mkdir -p logs

ca="${NODE_EXTRA_CA_CERTS:-}"
if [ -z "$ca" ] || [ ! -f "$ca" ]; then exit 0; fi # no proxy CA: the runtime downloads modules itself

# Pinned to the Deno inside supabase/edge-runtime v1.81.0, so the cache format matches.
deno_version=2.1.4
tool="$HOME/.cache/starter-app/deno-$deno_version"
deno="$tool/node_modules/.bin/deno"
if [ ! -x "$deno" ]; then
  mkdir -p "$tool"
  npm install --no-save --no-audit --no-fund --prefix "$tool" "deno@$deno_version" > logs/deno-install.log 2>&1 ||
    { echo "Edge preload skipped: could not install deno@$deno_version (logs/deno-install.log)"; exit 1; }
fi

project=$(node -e 'const s=require("fs").readFileSync("supabase/config.jsonc","utf8");console.log(/"project_id":\s*"([^"]+)"/.exec(s)[1])')
volume="supabase_edge_runtime_$project"
docker volume inspect "$volume" > /dev/null 2>&1 ||
  docker volume create --label "com.supabase.cli.project=$project" --label "com.docker.compose.project=$project" "$volume" > /dev/null
cache=$(docker volume inspect "$volume" --format '{{.Mountpoint}}')

for fn in supabase/functions/*/; do
  fn=${fn%/}
  [ -f "$fn/index.ts" ] || continue
  DENO_DIR="$cache" DENO_CERT="$ca" "$deno" cache --quiet --no-lock --config "$fn/deno.json" "$fn/index.ts" >> logs/edge-preload.log 2>&1 ||
    { echo "Edge preload failed for $fn (logs/edge-preload.log)"; exit 1; }
done
echo "Edge function modules preloaded."
