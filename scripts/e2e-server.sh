#!/usr/bin/env bash
set -euo pipefail
mode="$1"
port="$2"
tmp="$E2E_TMP/$mode"
mkdir -p "$tmp"
root="$PWD"
python3 - "$root" "$tmp" <<'PY'
import pathlib, sys
root, tmp = map(pathlib.Path, sys.argv[1:])
config = (root / "wrangler.toml").read_text()
config = config.replace('[build]\ncommand = "npm run build"\n', "")
config = config.replace('main = "src/worker/index.ts"', f'main = "{root}/src/worker/index.ts"')
config = config.replace('directory = "./dist/client"', f'directory = "{tmp}/assets"')
config = config.replace('database_name = "labor-office-agent-mvp"', f'migrations_dir = "{root}/migrations"\ndatabase_name = "labor-office-agent-mvp"')
(tmp / "wrangler.toml").write_text(config)
PY
if [ "$mode" = on ]; then
  ./node_modules/.bin/wrangler d1 execute labor-office-agent-mvp --local --persist-to "$tmp/state" --config "$tmp/wrangler.toml" --command 'SELECT 1'
  python3 - "$tmp/state" "$root" <<'PYTHON'
import pathlib, sqlite3, sys
state, root = map(pathlib.Path, sys.argv[1:])
databases = [p for p in (state / "v3/d1/miniflare-D1DatabaseObject").glob("*.sqlite") if p.name != "metadata.sqlite"]
if len(databases) != 1:
    raise RuntimeError(f"Expected one D1 database, found {len(databases)}")
with sqlite3.connect(databases[0]) as db:
    db.execute("PRAGMA synchronous = OFF")
    for migration in sorted((root / "migrations").glob("*.sql")):
        db.executescript(migration.read_text())
    db.executescript((root / "src/web/e2e-seed.sql").read_text())
PYTHON
fi
