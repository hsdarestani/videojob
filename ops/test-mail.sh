#!/bin/bash
# Use only the temporary test DB and the Django file email backend.
set -euo pipefail
export VJ_LOCAL=1 DJANGO_SETTINGS_MODULE=config.mailtest
VJ_MAIL_TEST_DIR="$(mktemp -d)"
export VJ_MAIL_TEST_DIR
trap 'kill ${api:-} ${web:-} 2>/dev/null || true; rm -rf -- "$VJ_MAIL_TEST_DIR"' EXIT
cd backend
python manage.py migrate --noinput >/dev/null
daphne -b 127.0.0.1 -p 8000 config.asgi:application >"$VJ_MAIL_TEST_DIR/api.log" 2>&1 &
api=$!
cd ../web
cp -r .next/static .next/standalone/.next/
HOSTNAME=127.0.0.1 node .next/standalone/server.js >"$VJ_MAIL_TEST_DIR/web.log" 2>&1 &
web=$!
sleep 3
kill -0 "$web" "$api"
npx playwright test mailbox.spec.ts --output="$VJ_MAIL_TEST_DIR/results"
