#!/bin/bash
# Called only by the authorized host runner with prebuilt, revision-tagged images.
set -euo pipefail
umask 077
cd /opt/videojob-staging
exec 8>.release-lock
flock -n 8
[[ $1 =~ ^[0-9a-f]{40}$ ]]
export RELEASE="$1"
test "$(awk '/MemAvailable/{print $2}' /proc/meminfo)" -gt 8388608
test "$(df -Pk . | awk 'END{print $4}')" -gt 31457280
awk '$1>4{exit 1}' /proc/loadavg
if ! test -s .env; then
 for key in ADMIN_PASSWORD PGPASSWORD DJANGO_SECRET_KEY; do printf '%s=%s\n' "$key" "$(openssl rand -hex 36)"; done > .env
fi
project(){ docker compose --env-file .env -p videojob-staging -f "releases/$RELEASE/compose.yml" "$@"; }
project config -q
if test -s "releases/$RELEASE/images.tgz"; then
nice -n 18 ionice -c3 docker load -i "releases/$RELEASE/images.tgz" >/dev/null
rm "releases/$RELEASE/images.tgz"
else
 docker image inspect "videojob-api:$RELEASE" "videojob-web:$RELEASE" >/dev/null
fi
project up -d --no-recreate --wait --wait-timeout 120 db queue
project run --rm --no-deps api python manage.py migrate --noinput
project run --rm --no-deps api python manage.py demo
project run --rm --no-deps worker python manage.py clips
if ! project up -d --no-deps --wait --wait-timeout 150 api worker web || ! curl -fsS http://127.0.0.1:18431/api/health/ || ! curl -fsS http://127.0.0.1:18432/ >/dev/null; then
 if test -s current; then
   export RELEASE="$(cat current)"
   project up -d --no-deps --wait api worker web
 else
   project stop api web worker
 fi
 exit 1
fi
if test -s current; then cp current previous; fi
echo "$RELEASE" >current
project ps --format '{{.Service}} {{.State}} {{.Health}}'
docker stats --no-stream --format '{{.Name}} {{.CPUPerc}} {{.MemUsage}}' $(project ps -q)
