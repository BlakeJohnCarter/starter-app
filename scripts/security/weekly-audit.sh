#!/usr/bin/env bash
# The weekly model audit (.github/workflows/security-audit.yml), with Cloudflare's security-audit skill
# (.claude/skills/security-audit, see SOURCE.md there). Steps, each one read-only agent per prompt:
#   1. unit review   2. second check of every finding   3. cross-unit pass   4. second check of its new findings
# then FINAL-REPORT.md. The skill's scripts plan, merge and gate; the agents only read the checkout.
#
#   OUT=<dir> MODEL=opus EFFORT=medium scripts/security/weekly-audit.sh [last baseline.json]
#
# A prompt whose reply already exists in $OUT is not run again, so a rerun into the same $OUT resumes, and a dry
# run with saved replies costs nothing. SELF_TEST=0 skips the agent tool-limit self-test (only for such dry runs).
set -euo pipefail

: "${OUT:?set OUT to the audit directory}"
MODEL="${MODEL:-opus}"
EFFORT="${EFFORT:-medium}"
REPO="$(pwd)"
SKILL="$REPO/.claude/skills/security-audit"
LAST="${1:-}"
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"

agents() { # <prompt dir> <reply dir> <marker>
  if ! compgen -G "$1/*.md" >/dev/null; then echo "No prompts in $1: nothing to run."; return 0; fi
  local status=0
  node "$SKILL/delegate/run-agents.cjs" --harness claude --model "$MODEL" --effort "$EFFORT" --repo "$REPO" \
    --packets "$1" --replies "$2" --marker "$3" --parallel 4 --timeout 1200 --yes || status=$?
  # 3 = a prompt has no reply. The merge lists it as not reviewed, and the next run reads it again.
  if [ "$status" -eq 3 ]; then echo "::warning::Some prompts in $1 got no reply. The report lists them."; status=0; fi
  return "$status"
}
merge_units() {
  local baseline=()
  if [ -s "$LAST" ]; then baseline=(--baseline "$LAST"); fi
  local status=0
  node "$SKILL/unit-review/merge-units.cjs" --plan "$OUT/plan/plan.json" --results "$OUT/results" --out "$OUT/report" \
    --repo . --sarif "$OUT/report/audit.sarif" --model "$MODEL" --effort "$EFFORT" --check-severity low \
    "${baseline[@]}" "$@" || status=$?
  if [ "$status" -eq 3 ]; then status=0; fi
  return "$status"
}
cross_unit() {
  node "$SKILL/unit-review/cross-unit.cjs" --report "$OUT/report/findings.json" --plan "$OUT/plan/plan.json" --repo . "$@"
}

# The skill's own files are not reviewed: they are vendored tooling, not the app.
plan=(--exclude .claude/skills/security-audit)
if [ -s "$LAST" ]; then plan+=(--baseline "$LAST"); fi
node "$SKILL/unit-review/plan-units.cjs" --repo . --out "$OUT/plan" "${plan[@]}"

if [ "${SELF_TEST:-1}" != 0 ]; then
  node "$SKILL/delegate/run-agents.cjs" --harness claude --model "$MODEL" --effort "$EFFORT" --repo "$REPO" \
    --replies "$OUT/self-test" --self-test --yes
fi

agents "$OUT/plan/packets" "$OUT/results" "=== REVIEW DATA ==="
merge_units --check-packets "$OUT/check"
agents "$OUT/check" "$OUT/check-replies" "=== FINDINGS TO CHECK ==="
merge_units --verdicts "$OUT/check-replies"

cross_unit --out "$OUT/cross-unit"
agents "$OUT/cross-unit" "$OUT/cross-unit-replies" "=== CROSS-UNIT DATA ==="
cross_unit --packets "$OUT/cross-unit" --replies "$OUT/cross-unit-replies" --out "$OUT/report" \
  --check-packets "$OUT/xcheck" --check-severity low
agents "$OUT/xcheck" "$OUT/xcheck-replies" "=== FINDINGS TO CHECK ==="
if compgen -G "$OUT/xcheck/*.md" >/dev/null; then
  cross_unit --packets "$OUT/cross-unit" --replies "$OUT/cross-unit-replies" --out "$OUT/report" \
    --verdicts "$OUT/xcheck-replies" --check-severity low
fi

node "$SKILL/unit-review/final-report.cjs" --out "$OUT" --repo .
