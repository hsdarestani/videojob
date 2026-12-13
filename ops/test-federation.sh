#!/bin/bash
# CI-only disposable client. Never overwrite the release bundle with issuer UI.
set -euo pipefail
test "${GITHUB_ACTIONS:-}" = true
test "${VJ_LOCAL:-}" = 1
export NEXT_PUBLIC_IDENTITY_FIXTURE=1
export VJ_IDENTITY_FIXTURE_KEY="$(python -c 'import secrets;print(secrets.token_hex(32))')"
tmp="$(mktemp -d)"
trap 'kill ${api:-} ${web:-} 2>/dev/null || true; rm -rf -- "$tmp"' EXIT
root="$PWD"
mkdir "$tmp/web"
ln -s "$root/backend" "$tmp/backend"
cp -r web/app web/tests web/*.json web/next.config.mjs web/playwright.config.ts "$tmp/web/"
cp -a web/node_modules "$tmp/web/"
cd "$tmp/web"
npm run build
cp -r .next/static .next/standalone/.next/
(cd "$root/backend"; exec daphne -b 127.0.0.1 -p 8000 config.asgi:application) >"$tmp/api.log" 2>&1 &
api=$!
HOSTNAME=127.0.0.1 node .next/standalone/server.js >"$tmp/web.log" 2>&1 &
web=$!
curl -fsS --retry 8 --retry-all-errors --retry-delay 2 http://127.0.0.1:3000/api/csrf/ >/dev/null
kill -0 "$api" "$web"
npx playwright test federation.spec.ts
