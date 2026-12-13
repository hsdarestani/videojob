#!/usr/bin/env bash
# Execute only on an empty, disposable CI database. Never reverse live migrations.
set -euo pipefail
test "${VJ_LOCAL:-}" = 1
old=$(realpath "${1:?previous checkout required}")/backend
new=$(realpath "$(dirname "$0")/../backend")
cd "$old"
python manage.py shell -c 'from django.db import connection; assert not connection.introspection.table_names()'
python manage.py migrate --noinput >/dev/null
python manage.py demo
python manage.py shell -c '
from jobs.models import Application, Communication, Job, User
u=User.objects.create(username="upgrade@example.invalid")
a=Application.objects.create(candidate=u, job=Job.objects.first(), anonymous=True, snapshot={"legacy": True})
Communication.objects.create(application=a,author=u,kind="message",text="legacy")
'
cd "$new"
python manage.py migrate --plan
python manage.py migrate --noinput
python manage.py migrate --check
python manage.py shell -c '
from django.db import connection
from jobs.models import Communication
c=Communication.objects.get()
assert c.host_id is c.ends is c.cancelled is c.meeting is None
assert c.application.snapshot=={"legacy":True}
connection.check_constraints()
'
cd "$old"
python manage.py shell -c '
from jobs.models import Communication, Job
assert Job.objects.count()==3
c=Communication.objects.get()
assert c.text=="legacy" and c.application.anonymous
c.text="rollback"
c.save()
'
cd "$new"
python manage.py shell -c '
from jobs.models import Communication
assert Communication.objects.get().text=="rollback"
print("PREVIOUS_RELEASE_READ_WRITE_OK")
'
