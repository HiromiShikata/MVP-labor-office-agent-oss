#!/usr/bin/env bash
set -euo pipefail
E2E_TMP="$(mktemp -d)"
export E2E_TMP
cleanup() {
  for mode in on off; do
    if [ -f "$E2E_TMP/$mode/wrangler.pid" ]; then
      pid=$(cat "$E2E_TMP/$mode/wrangler.pid")
      if [ -r "/proc/$pid/cmdline" ] && tr '\0' ' ' < "/proc/$pid/cmdline" | grep -Fq "$E2E_TMP/$mode/wrangler.toml"; then
        kill "$pid" 2>/dev/null || true
      fi
    fi
  done
  rm -rf "$E2E_TMP"
}
trap cleanup EXIT
mkdir -p "$E2E_TMP/on" "$E2E_TMP/off"
VITE_WEB_SCREENS_ENABLED=true ./node_modules/.bin/vite build --outDir "$E2E_TMP/on/assets"
env -u VITE_WEB_SCREENS_ENABLED ./node_modules/.bin/vite build --outDir "$E2E_TMP/off/assets"
bash scripts/e2e-server.sh on 18871 &
on_pid=$!
bash scripts/e2e-server.sh off 18872 &
off_pid=$!
on_status=0
off_status=0
wait "$on_pid" || on_status=$?
wait "$off_pid" || off_status=$?
if (( on_status != 0 || off_status != 0 )); then
  exit 1
fi
cp -a "$E2E_TMP/on/state" "$E2E_TMP/off/state"
./node_modules/.bin/playwright test
