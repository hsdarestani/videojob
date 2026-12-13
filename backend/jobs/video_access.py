"""One approval and ownership rule for vacancy metadata and HLS reads."""
from django.conf import settings

from .models import Job


def visible_job_clip(asset, sandbox):
    owner = asset.owner
    profile = getattr(owner, "profile", None)
    if not (asset.kind == "job" and asset.approved and asset.state == "ready"
            and owner.is_active and profile and profile.adult):
        return False
    if profile.sandbox == sandbox:
        return True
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
