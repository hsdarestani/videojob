#!/usr/bin/env bash
# Run as an unprivileged user with PostgreSQL 16 binaries, age >=1.4 and FFmpeg.
# Uses password-protected loopback servers with disposable synthetic data, never caller PG settings.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'for db in source restore; do if test -f "$work/$db/postmaster.pid"; then pg_ctl -D "$work/$db" -m fast stop >/dev/null; fi; done; rm -rf "$work"' EXIT
unset PGSERVICE PGSERVICEFILE PGHOSTADDR PGOPTIONS PGPORT PGPASSWORD PGDATABASE PGPASSFILE REDIS_URL
export PGUSER=postgres VJ_LOCAL=1 PGHOST=127.0.0.1
PGPASSWORD=$(openssl rand -hex 32)
export PGPASSWORD
printf '%s\n' "$PGPASSWORD" > "$work/secret"

for db in source restore; do
  PGPORT=$(python -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')
  export PGPORT
  echo "$PGPORT" >"$work/$db.port"

  initdb -D "$work/$db" -U postgres -A scram-sha-256 --pwfile="$work/secret" --locale=C --encoding=UTF8 >/dev/null
  pg_ctl -D "$work/$db" -l "$work/$db.log" -o "-h 127.0.0.1 -k '' -p $PGPORT" -w start >/dev/null || { cat "$work/$db.log"; exit 1; }
  createdb videojob
done
PGPORT=$(cat "$work/source.port")
export PGDATABASE=videojob
psql -X -v ON_ERROR_STOP=1 -q <<'SQL'
CREATE SCHEMA vj;
ALTER ROLE postgres SET search_path = vj,public;
\getenv pass PGPASSWORD
CREATE ROLE vj_backup LOGIN PASSWORD :'pass';
GRANT USAGE ON SCHEMA vj TO vj_backup;
ALTER DEFAULT PRIVILEGES IN SCHEMA vj GRANT SELECT ON TABLES TO vj_backup;
ALTER DEFAULT PRIVILEGES IN SCHEMA vj GRANT SELECT ON SEQUENCES TO vj_backup;
SQL
export VIDEOJOB_MEDIA="$work/media" VIDEOJOB_SPOOL="$work/spool" VIDEOJOB_MAX_MIB=20
mkdir "$VIDEOJOB_MEDIA" "$VIDEOJOB_SPOOL"
(
  cd backend
  python - <<'PY'
import os
os.environ["DJANGO_SETTINGS_MODULE"] = "config.settings"
import django
django.setup()
from django.conf import settings
from django.core.management import call_command
from pathlib import Path
settings.MEDIA_ROOT = Path(os.environ["VIDEOJOB_MEDIA"])
for task in ("migrate", "demo", "clips"):
    call_command(task, verbosity=0, skip_checks=True)
PY
)
age-keygen -o "$work/identity" 2>/dev/null
AGE_RECIPIENT=$(age-keygen -y "$work/identity")
export AGE_RECIPIENT
synthetic_capture() {
  PGUSER=vj_backup PYTHONPATH=ops python - <<'PYTHON'
from pathlib import Path
import os
from backup import capture, MIB
capture(Path(os.environ["VIDEOJOB_SPOOL"]), os.environ["AGE_RECIPIENT"],
        Path(os.environ["VIDEOJOB_MEDIA"]), 20 * MIB, free_floor=256*MIB)
PYTHON
}
synthetic_capture
# Simulate a missing derivative and require zero newly published backups.
rm "$(find "$VIDEOJOB_MEDIA" -name 'index.m3u8' -print -quit)"
if synthetic_capture 2>/dev/null; then exit 1; fi
cd "$VIDEOJOB_SPOOL"
test "$(find . -name '*.dump.age' | wc -l)" = 2
for archive in *.dump.age; do
  python - "$archive" <<'PY'
import hashlib, json, pathlib, sys
f = pathlib.Path(sys.argv[1])
m = json.loads(pathlib.Path(f.name + ".json").read_text())
assert m["size"] == f.stat().st_size and m["filename"] == f.name
assert m["sha256"] == hashlib.sha256(f.read_bytes()).hexdigest()
PY
done
PGPORT=$(cat "$work/restore.port")
age -d -i "$work/identity" videojob-staging_*.dump.age | pg_restore --exit-on-error --no-owner --no-privileges -d videojob
test "$(psql -XAtc "SELECT count(*) FROM vj.jobs_job j JOIN vj.jobs_company c ON j.company_id=c.id WHERE c.approved")" = 3
age -d -i "$work/identity" -o "$work/media.tar" videojob-staging-media_*.dump.age
python - "$work/media.tar" <<'PY'
import psycopg, sys, tarfile, subprocess
with psycopg.connect() as db, tarfile.open(sys.argv[1]) as archive:
    ids = list(db.execute("SELECT id FROM vj.jobs_asset WHERE state='ready'"))
    assert len(ids) == 3
    for (pk,) in ids:
        base = f"hls/{pk}/"
        for variant in ["index", "360", "720"]:
            data = archive.extractfile(base + variant + ".m3u8").read().decode()
            assert data.startswith("#EXTM3U")
            clips = [s for s in data.splitlines() if s and not s.startswith("#")]
            assert clips and all(archive.getmember(base + s).size for s in clips)
            if variant != "index":
                stream = b"".join(archive.extractfile(base+s).read() for s in clips)
                subprocess.run(["ffmpeg","-v","error","-xerror","-threads","1","-i","pipe:0","-f","null","-"],input=stream,check=True)
print("SYNTHETIC_AGE_HYBRID_OK ISOLATED_POSTGRES_OK JOBS=3 HLS_RENDITIONS_DECODED=6")
PY
