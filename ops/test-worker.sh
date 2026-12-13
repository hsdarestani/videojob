#!/bin/bash
set -euo pipefail
test "${VJ_LOCAL:-}" = 1
test -n "$REDIS_URL"
cd backend
python manage.py migrate --noinput >/dev/null
celery -A config worker --pool=solo --concurrency=1 --loglevel=WARNING >/tmp/vj-task-test.log 2>&1 &
worker=$!
trap 'kill "$worker" 2>/dev/null || true' EXIT
VJ_SYNTHETIC_MEDIA=0 python manage.py shell -c '
from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from jobs.models import Asset
from jobs.tasks import process
from time import sleep
owner=User.objects.create_user(username="worker-fixture@example.invalid")
asset=Asset.objects.create(owner=owner,kind="cv",file=SimpleUploadedFile("fixture.pdf",b"invalid document"))
process.delay(str(asset.pk))
for i in range(50):
 sleep(.4)
 asset.refresh_from_db()
 if asset.state=="quarantine": break
assert asset.state=="quarantine",asset.state
asset.file.delete(save=False)
owner.delete()
print("CELERY_REDIS_QUARANTINE_OK")
'
