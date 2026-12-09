#!/usr/bin/env bash
# Verify the repository from a clean clone, exactly as a judge would:
# clone -> npm ci -> npm test -> npm run build -> npm run dev -> HTTP 200.
#
#   bash scripts/fresh-clone-check.sh
#
# It writes artifacts/fresh-clone-check.json. Nothing here touches the chain
# or the live deployment; it only proves the source runs on a fresh machine.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK="${1:-/tmp/deadline-fresh-clone}"
REPO="${FRESH_CLONE_REPO:-https://github.com/xShadowxIQ/deadline-markets.git}"

rm -rf "$WORK"
echo "cloning $REPO -> $WORK"
git clone --depth 1 "$REPO" "$WORK" >/dev/null 2>&1 || { echo "CLONE FAILED"; exit 1; }

cd "$WORK" || exit 1
NODE_V="$(node -v 2>/dev/null)"
NPM_V="$(npm -v 2>/dev/null)"

echo "npm ci..."
CI_OUT="$(npm ci 2>&1)"; CI_RC=$?
echo "npm test..."
TEST_OUT="$(npm test 2>&1)"; TEST_RC=$?
TEST_COUNT="$(printf '%s' "$TEST_OUT" | grep -Eo 'Tests +[0-9]+ passed' | tail -1 | grep -Eo '[0-9]+')"
TEST_FILES="$(printf '%s' "$TEST_OUT" | grep -Eo 'Test Files +[0-9]+ passed' | tail -1 | grep -Eo '[0-9]+')"

echo "npm run build..."
BUILD_OUT="$(npm run build 2>&1)"; BUILD_RC=$?

echo "npm run dev..."
npm run dev >"$WORK/dev.log" 2>&1 &
DEV_PID=$!
sleep 18
HTTP_STATUS="$(curl -s -o "$WORK/index.html" -w '%{http_code}' --max-time 15 http://localhost:5173/ 2>/dev/null)"
TITLE="$(grep -o '<title>[^<]*</title>' "$WORK/index.html" 2>/dev/null | head -1 | sed 's/<[^>]*>//g')"
# Reap the whole dev-server tree, children first. `npm run dev` spawns vite as
# a child, so killing npm alone leaves the server running.
collect() { local p="$1" c; for c in $(pgrep -P "$p" 2>/dev/null); do collect "$c"; done; echo "$p"; }
DEV_TREE="$(collect "$DEV_PID")"
echo "stopping dev server pids: $DEV_TREE"
kill -TERM $DEV_TREE 2>/dev/null
sleep 3
for p in $DEV_TREE; do kill -0 "$p" 2>/dev/null && kill -KILL "$p" 2>/dev/null; done
sleep 1

mkdir -p "$ROOT/artifacts"
cat > "$ROOT/artifacts/fresh-clone-check.json" <<JSON
{
  "verifiedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "repo": "$REPO",
  "cloneDir": "$WORK",
  "node": "$NODE_V",
  "npm": "$NPM_V",
  "npmCi": { "exitCode": $CI_RC },
  "npmTest": { "exitCode": $TEST_RC, "testFilesPassed": ${TEST_FILES:-0}, "testsPassed": ${TEST_COUNT:-0} },
  "npmRunBuild": { "exitCode": $BUILD_RC },
  "npmRunDev": { "httpStatus": "${HTTP_STATUS:-000}", "title": "$TITLE" },
  "allGreen": $([ "$CI_RC" -eq 0 ] && [ "$TEST_RC" -eq 0 ] && [ "$BUILD_RC" -eq 0 ] && [ "$HTTP_STATUS" = "200" ] && echo true || echo false)
}
JSON

echo "wrote $ROOT/artifacts/fresh-clone-check.json"
cat "$ROOT/artifacts/fresh-clone-check.json"
[ "$CI_RC" -eq 0 ] && [ "$TEST_RC" -eq 0 ] && [ "$BUILD_RC" -eq 0 ] && [ "$HTTP_STATUS" = "200" ]
