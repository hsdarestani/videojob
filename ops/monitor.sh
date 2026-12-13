#!/bin/bash
# Called every five minutes. Do not copy requests or container logs into alerts.
set -euo pipefail
cd /opt/videojob-staging
exec 8>.monitor-lock
flock -n 8 || exit 0
export RELEASE="$(cat current)"
project(){ docker compose -p videojob-staging --env-file .env -f "releases/$RELEASE/compose.yml" "$@"; }
status=ok
for service in db queue api worker web; do
 id=$(project ps -q "$service" 2>/dev/null || true)
 if [[ -z "$id" ]]; then status="missing-$service"; break; fi
 state=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$id" 2>/dev/null || true)
 if [[ "$state" != healthy && "$state" != running ]]; then status="unhealthy-$service"; break; fi
done
curl -fsS --max-time 8 --resolve videojob.smarbiz.sbs:443:127.0.0.1 https://videojob.smarbiz.sbs/api/health/ 2>/dev/null | grep -q '"ok": true' || status=database-probe
curl -fsS --max-time 8 --resolve videojob.smarbiz.sbs:443:127.0.0.1 https://videojob.smarbiz.sbs/ >/dev/null 2>&1 || status=web-probe
openssl x509 -in /etc/letsencrypt/live/videojob.smarbiz.sbs/cert.pem -noout -checkend 1209600 >/dev/null || status=certificate
available=$(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo)
space=$(df -Pk . | awk 'END{print int($4/1048576)}')
if (( available < 4096 || space < 20 )); then status=capacity; fi
severity=info
if test "$status" != ok; then severity=err; fi
logger -t videojob-staging -p "user.$severity" "{\"event\":\"health\",\"status\":\"$status\",\"available_mib\":$available,\"free_gib\":$space}"
echo "VJ HEALTH $status"
test "$status" = ok
