#!/bin/bash
set -euo pipefail
export VJ_LOCAL=1
bash ops/test-mail.sh
export VJ_DEMO_PASSWORD="$(python -c 'import secrets; print(secrets.token_urlsafe(24))')"
cd backend
python manage.py migrate --noinput >/dev/null
python manage.py demo
DJANGO_SETTINGS_MODULE=config.browser_checks daphne -b 127.0.0.1 -p 8000 config.asgi:application >/tmp/vj-api.log 2>&1 &
api=$!
cd ../web
cp -r .next/static .next/standalone/.next/
HOSTNAME=127.0.0.1 node .next/standalone/server.js >/tmp/vj-web.log 2>&1 &
web=$!
trap 'kill "$api" "$web" 2>/dev/null || true' EXIT
sleep 3
npm test
