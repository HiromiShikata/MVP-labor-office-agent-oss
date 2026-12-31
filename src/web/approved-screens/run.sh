#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")/../../.." && pwd)
: "${BROWSER:?BROWSER must point to Chromium headless shell}"
out=$(mktemp -d)
cleanup() {
  if [ -n "${server_pid:-}" ] && [ -r "/proc/$server_pid/cmdline" ] && tr '\0' ' ' < "/proc/$server_pid/cmdline" | grep -Fq "$out/wrangler.toml"; then
    kill "$server_pid" 2>/dev/null || true
    wait "$server_pid" 2>/dev/null || true
  fi
  rm -rf "$out"
}
trap cleanup EXIT
mkdir -p "$out/assets" "$out/state" "$out/shots"
export OUT="$out"
office_password=$(python3 -c 'import secrets; print(secrets.token_urlsafe(24))')
client_password=$(python3 -c 'import secrets; print(secrets.token_urlsafe(24))')
consult_password=$(python3 -c 'import secrets; print(secrets.token_urlsafe(24))')
export LOCAL_OFFICE_PASSWORD="$office_password"
export LOCAL_CLIENT_PASSWORD="$client_password"
export LOCAL_CONSULT_PASSWORD="$consult_password"
python3 - "$root" "$out" <<'PY'
import pathlib
import os
import sys
root, out = map(pathlib.Path, sys.argv[1:])
config = (root / "wrangler.toml").read_text()
config = config.replace('[build]\ncommand = "npm run build"\n', "")
config = config.replace('main = "src/worker/index.ts"', f'main = "{root}/src/worker/index.ts"')
config = config.replace('directory = "./dist/client"', f'directory = "{out}/assets"')
config = config.replace('database_name = "labor-office-agent-mvp"', f'migrations_dir = "{root}/migrations"\ndatabase_name = "labor-office-agent-mvp"')
(out / "wrangler.toml").write_text(config)
(out / ".dev.vars").write_text(f'BASIC_AUTH_USERNAME=local-office\nBASIC_AUTH_PASSWORD={os.environ["LOCAL_OFFICE_PASSWORD"]}\nCLIENT_CREDENTIALS=[{{"username":"local-client","password":"{os.environ["LOCAL_CLIENT_PASSWORD"]}","clientId":"c01"}},{{"username":"local-consult","password":"{os.environ["LOCAL_CONSULT_PASSWORD"]}","clientId":"c02"}}]\n')
PY
VITE_WEB_SCREENS_ENABLED=true "$root/node_modules/.bin/vite" build --outDir "$out/assets"
"$root/node_modules/.bin/wrangler" d1 migrations apply labor-office-agent-mvp --local --persist-to "$out/state" --config "$out/wrangler.toml"
"$root/node_modules/.bin/wrangler" d1 execute labor-office-agent-mvp --local --persist-to "$out/state" --config "$out/wrangler.toml" --file "$root/src/web/approved-screens/seed.sql"
cp -a "$out/state" "$out/base-state"
maxima_1280=(0.020 0.001 0.000 0.001 0.199 0.001 0.023 0.031 0.118 0.005 0.021 0.003)
maxima_400=(0.000 0.003 0.001 0.001 0.124 0.001 0.007 0.000 0.078 0.013 0.067 0.006)
failed=0
for width in 400 1280; do
  width_state="$out/state-$width"
  cp -a "$out/base-state" "$width_state"
  (
    cd "$out"
    "$root/node_modules/.bin/wrangler" dev --local --port 48671 --persist-to "$width_state" --config "$out/wrangler.toml"
  ) > "$out/server-$width.log" 2>&1 &
  server_pid=$!
  for attempt in $(seq 1 60); do
    if curl -fsS -u "local-office:$office_password" http://127.0.0.1:48671/health >/dev/null 2>&1; then
      break
    fi
    if ! kill -0 "$server_pid" 2>/dev/null; then
      cat "$out/server-$width.log"
      exit 1
    fi
    sleep 1
  done
  curl -fsS -u "local-office:$office_password" http://127.0.0.1:48671/health >/dev/null
  for index in $(seq 0 11); do
    if [ "$index" -eq 11 ]; then
      "$root/node_modules/.bin/wrangler" d1 execute labor-office-agent-mvp --local --persist-to "$width_state" --config "$out/wrangler.toml" --command "UPDATE procedure_cases SET employee_id='e01',status='collecting_info' WHERE id='proc-qual'; UPDATE application_drafts SET status='drafted',approved_by=NULL,approved_at=NULL WHERE procedure_case_id='proc-qual';"
    fi
    BROWSER="$BROWSER" ARG="${ARG:-}" OUT="$out" LOCAL_OFFICE_PASSWORD="$office_password" LOCAL_CLIENT_PASSWORD="$client_password" LOCAL_CONSULT_PASSWORD="$consult_password" node "$root/src/web/approved-screens/shoot.mjs" "$index" "$width"
    screen=$(printf '%02d' "$((index + 1))")
    if [ "$width" -eq 1280 ]; then
      maximum=${maxima_1280[$index]}
    else
      maximum=${maxima_400[$index]}
    fi
    actual="$out/shots/$(printf '%s' "$screen")-"
    case "$index" in
      0) base=01-consultations-list ;;
      1) base=02-consultation-pending ;;
      2) base=03-consultation-auto ;;
      3) base=04-procedures-list ;;
      4) base=05-procedure-detail ;;
      5) base=06-clients-list ;;
      6) base=07-client-detail ;;
      7) base=08-subsidies ;;
      8) base=09-evidence ;;
      9) base=10-portal-consultations ;;
      10) base=11-portal-employees ;;
      11) base=12-portal-procedures ;;
    esac
    actual="$out/shots/${base}-${width}.png"
    args=("$root/src/web/approved-screens/approved/${base}-${width}.png" "$actual")
    if [ "$index" -eq 7 ]; then args+=(08); fi
    result=$(python3 "$root/src/web/approved-screens/overlay.py" "${args[@]}")
    percentage=${result%%\%*}
    printf '%s %spx %s (max %s%%)\n' "$screen" "$width" "$result" "$maximum"
    python3 - "$percentage" "$maximum" <<'PY' || failed=1
import sys
if float(sys.argv[1]) > float(sys.argv[2]):
    raise SystemExit(1)
PY
  done
  kill "$server_pid" 2>/dev/null || true
  wait "$server_pid" 2>/dev/null || true
  server_pid=
done
exit "$failed"
