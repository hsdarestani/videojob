#!/bin/bash
# Called only by the authorized host runner with prebuilt, revision-tagged images.
set -euo pipefail
umask 077
cd /opt/videojob-staging
exec 8>.release-lock
flock -n 8
[[ $1 =~ ^[0-9a-f]{40}$ ]]
export RELEASE="$1"
previous_release=$(cat current 2>/dev/null || true)
previous_mode=restricted
if [[ -n "$previous_release" && -f "releases/$previous_release/mode" ]]; then
 previous_mode=$(cat "releases/$previous_release/mode")
fi
mode=${2:-$previous_mode}
[[ "$mode" == restricted || "$mode" == public ]]
if [[ "$previous_release" == "$RELEASE" && "$mode" != "$previous_mode" ]]; then
 echo 'Changing deployment mode requires a new release revision.' >&2
 exit 1
fi
if [[ "$previous_mode" == public && "$mode" != public ]]; then
 echo 'Use a public-compatible revision for rollback after launch.' >&2
 exit 1
fi
test "$(awk '/MemAvailable/{print $2}' /proc/meminfo)" -gt 8388608
# Preserve the default 30 GiB floor; the authorized public runner may
# use 25 GiB for this prebuilt release, above the 20 GiB health alert.
disk_floor=31457280
if [[ "$mode" == public && "${VJ_DISK_FLOOR_GIB:-30}" == 25 ]]; then
 disk_floor=26214400
fi
test "$(df -Pk . | awk 'END{print $4}')" -gt "$disk_floor"
awk '$1>4{exit 1}' /proc/loadavg
if ! test -s .env; then
 for key in ADMIN_PASSWORD PGPASSWORD DJANGO_SECRET_KEY; do printf '%s=%s\n' "$key" "$(openssl rand -hex 36)"; done > .env
fi
project(){
 local files=(-f "releases/$RELEASE/compose.yml")
 if [[ "$mode" == public ]]; then files+=(-f "releases/$RELEASE/public.yml"); fi
 docker compose --env-file .env -p videojob-staging "${files[@]}" "$@"
}
project config -q
if test -s "releases/$RELEASE/images.tgz"; then
nice -n 18 ionice -c3 docker load -i "releases/$RELEASE/images.tgz" >/dev/null
rm "releases/$RELEASE/images.tgz"
else
 docker image inspect "videojob-api:$RELEASE" "videojob-web:$RELEASE" >/dev/null
fi
web_sandbox=$(docker image inspect -f '{{index .Config.Labels "org.videojob.sandbox"}}' "videojob-web:$RELEASE")
if [[ "$mode" == public ]]; then
 test "$web_sandbox" = 0
elif [[ "$web_sandbox" == 0 ]]; then
 echo 'The restricted installation requires a preview web build.' >&2
 exit 1
fi
project up -d --no-recreate --wait --wait-timeout 120 db queue
if [[ "$mode" == public ]]; then
 cleanup_scanner=0
 if [[ "$previous_mode" != public ]]; then cleanup_scanner=1; fi
 trap 'if [[ "$cleanup_scanner" == 1 ]]; then project stop scanner || true; fi' EXIT
 project up -d --wait --wait-timeout 300 scanner
fi
project run --rm --no-deps api python manage.py migrate --noinput
if [[ "$mode" == public ]]; then
 project run --rm --no-deps api python manage.py check_public
else
 project run --rm --no-deps api python manage.py demo
 project run --rm --no-deps worker python manage.py clips
fi
if ! project up -d --no-deps --wait --wait-timeout 150 api worker web || ! curl -fsS http://127.0.0.1:18431/api/health/ || ! curl -fsS http://127.0.0.1:18432/ >/dev/null; then
 if [[ "$mode" == public && "$previous_mode" != public ]]; then
   project stop scanner || true
   cleanup_scanner=0
 fi
 if [[ -n "$previous_release" ]]; then
   export RELEASE="$previous_release"
   mode="$previous_mode"
   project up -d --no-deps --wait api worker web
 else
   project stop api web worker
 fi
 exit 1
fi
printf '%s\n' "$mode" >"releases/$RELEASE/mode"
if [[ "$mode" == public ]]; then cleanup_scanner=0; fi
if [[ -n "$previous_release" && "$previous_release" != "$RELEASE" ]]; then
 printf '%s\n' "$previous_release" >previous
fi
printf '%s\n' "$RELEASE" >.current.next
mv .current.next current
project ps --format '{{.Service}} {{.State}} {{.Health}}'
docker stats --no-stream --format '{{.Name}} {{.CPUPerc}} {{.MemUsage}}' $(project ps -q)
