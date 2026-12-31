#!/usr/bin/env bash
set -euo pipefail
echo "$$" > "$E2E_TMP/$1/wrangler.pid"
exec ./node_modules/.bin/wrangler dev --local --config "$E2E_TMP/$1/wrangler.toml" --persist-to "$E2E_TMP/$1/state" --ip 127.0.0.1 --port "$2" --var BASIC_AUTH_USERNAME:e2e-office --var BASIC_AUTH_PASSWORD:e2e-office-password --var 'CLIENT_CREDENTIALS:[{"username":"e2e-client","password":"e2e-client-password","clientId":"e2e-sample-client"}]'
