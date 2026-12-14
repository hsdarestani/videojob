"""Generate motion studies locally, never ingest external input here."""

from django.core.management.base import BaseCommand, CommandError
from django.conf import settings
from jobs.models import Job, Asset
from jobs.tasks import transcode, run
from pathlib import Path
from shutil import rmtree
from tempfile import TemporaryDirectory


def attach_study(job, owner, index):
    asset = Asset(owner=owner, kind="job", approved=True, state="ready")
    destination = settings.MEDIA_ROOT / "hls" / str(asset.pk)
    palettes = [
        "0x6a42e1:0xd9ff6e:0x281249",
        "0xee6648:0xffdd9b:0x54174a",
        "0x198c83:0x90f1df:0x193052",
    ]
    c0, c1, c2 = palettes[index].split(":")
    expression = (
        f"gradients=size=360x640:rate=24:c0={c0}:c1={c1}:c2={c2}:n=3:"
        f"type=spiral:speed=0.07:seed={41 + index}"
    )
    try:
        with TemporaryDirectory() as work:
            source = Path(work) / "study.mp4"
            run(
                "ffmpeg", "-v", "error", "-f", "lavfi", "-i", expression,
                "-t", "8", "-threads", "1", "-vf", "format=yuv420p",
                "-c:v", "libx264", str(source),
            )
            asset.duration = transcode(source, destination, 180)
        asset.save()
        job.videos.add(asset)
    except Exception:
        rmtree(destination, ignore_errors=True)
        raise


class Command(BaseCommand):
    def handle(self, **kwargs):
        if not settings.DEV and not settings.SANDBOX:
            raise CommandError("Demo only")
        for i, j in enumerate(
            Job.objects.filter(
                company__membership__user__username="studio@example.invalid",
                company__sandbox=None,
            ).order_by("id")[:3]
        ):
            if j.videos.exists():
                continue
            owner = j.company.membership_set.first().user
            attach_study(j, owner, i)
