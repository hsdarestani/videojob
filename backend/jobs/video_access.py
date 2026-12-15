"""One approval and ownership rule for vacancy metadata and HLS reads."""
from datetime import datetime, timezone

from django.conf import settings
from django.db.models import Q

from .models import Job

PRESENTATION_SANDBOX = "a241e65f-d374-49d8-a157-8edc19612155"
PRESENTATION_JOB_IDS = ("57956ad8-3ff1-5980-8106-3f3076f7c4d2", "4d522dda-12b0-571b-868c-ec19d4dbd2e2")
# Preserve the two curated clips and allow subsequently imported source videos,
# without resurfacing the older synthetic title cards. Approval remains required.
PRESENTATION_MEDIA_CUTOFF = datetime(2026, 12, 15, 14, 41, 31, tzinfo=timezone.utc)


def presentation_job_media():
    return Q(kind="job") & (Q(pk__in=PRESENTATION_JOB_IDS) | (Q(created__gte=PRESENTATION_MEDIA_CUTOFF) & ~Q(file="")))


def presentation_job_visible(asset):
    return (str(asset.pk) in PRESENTATION_JOB_IDS or
            (asset.created >= PRESENTATION_MEDIA_CUTOFF and bool(asset.file)))


def visible_job_clip(asset, sandbox):
    owner = asset.owner
    profile = getattr(owner, "profile", None)
    if not (asset.kind == "job" and asset.approved and asset.state == "ready"
            and owner.is_active and profile and profile.adult):
        return False
    if profile.sandbox == sandbox:
        return str(sandbox) != PRESENTATION_SANDBOX or presentation_job_visible(asset)
    # clips generates eight-second studies directly into private HLS storage.
    # No uploaded source, edit recipe or sandbox-owned asset qualifies.
    if not (settings.SANDBOX and sandbox and profile.sandbox is None
            and profile.role == "employer" and profile.consent_version == "synthetic"
            and owner.username == "studio@example.invalid"
            and not asset.file and asset.recipe is None and asset.duration == 8):
        return False
    return Job.objects.filter(
        videos=asset, suspended=False, company__approved=True, company__sandbox=None,
        company__membership__user=owner, company__membership__owner=True,
        company__name__in=("Kern Studio", "Morgenrot", "Alpwerk"),
    ).exists()
