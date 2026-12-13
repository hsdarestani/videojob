# VideoJob

Video-first recruitment for Germany, Austria and Switzerland. This is a work in progress. All 128 selected features remain in the launch scope.

[Open the synthetic staging environment](https://videojob.smarbiz.sbs/) · [Requirements](docs/TRACEABILITY.md) · [Roadmap](docs/ROADMAP.md) · [Decisions](docs/ARCHITECTURE.md) · [Security and operations](docs/RUNBOOK.md) · [Handover](docs/HANDOVER.md)

Select **Ich suche Arbeit**, open a job and choose **Bewerben**. Submit the application, then go to **Profil → Zur Firmenansicht → Bewerbungen** in the same browser to see the other side. Use fictional information only. Each staging browser has its own synthetic organizations. The motion clips demonstrate adaptive playback. Public sign-up, admin access and user media ingestion are disabled on staging.

## Run locally

Use Python 3.12, Node 24, FFmpeg with libx264 and a clean virtual environment. For local-only SQLite with eager tasks, run the following in one terminal.

```bash
cd backend
python -m pip install -r requirements.txt
export VJ_LOCAL=1
python manage.py migrate
python manage.py demo
python manage.py clips
daphne -b 127.0.0.1 -p 8000 config.asgi:application
```

In another terminal run `cd web && npm ci && npm run dev`. Visit http://127.0.0.1:3000 and register a test account. Use `python manage.py createsuperuser` in the same local backend environment for review at http://127.0.0.1:8000/admin/. Set a unique secret outside source control before any network exposure. Local email registration does not establish mailbox ownership.

For parity use an empty PostgreSQL database and dedicated Redis instance, with PGHOST, PGPORT, PGUSER, PGDATABASE, PGPASSWORD and REDIS_URL exported. Use `celery -A config worker --pool=solo --concurrency=1` from backend. Unscanned media fails closed. Never enable the test scanner bypass with untrusted media. The staging Compose configuration deliberately requires prebuilt revision-tagged images and separate secrets. It is not a local bootstrap.

## Verification

- Run `python ops/verify_scope.py` from the repository root.
- Inside backend run `VJ_LOCAL=1 python manage.py test` and `VJ_LOCAL=1 python manage.py spectacular --file schema.yml --validate --fail-on-warn`. The online schema endpoint requires staff. Some response bodies remain generic.
- From web run `npm ci && npx playwright install chromium && npm run build`. From root run `bash ops/test-worker.sh` and `bash ops/e2e.sh` with VJ_LOCAL=1 and fresh disposable PostgreSQL and Redis. These scripts create fixtures and start local processes.
- In mobile run `npm ci && npm test && npx expo export --platform all`. Configure EXPO_PUBLIC_API_URL for a controlled API with candidate login enabled. Signed devices and native permission behavior are still unverified.
