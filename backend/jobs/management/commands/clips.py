"""Generate motion studies locally, never ingest external input here."""

from django.core.management.base import BaseCommand, CommandError
from django.conf import settings
from jobs.models import Job, Asset
from jobs.tasks import transcode, run
from pathlib import Path
from tempfile import TemporaryDirectory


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
            a = Asset(owner=owner, kind="job", approved=True, state="ready")
            with TemporaryDirectory() as d:
                src = Path(d) / "study.mp4"
                palettes = [
                    "0x6a42e1:0xd9ff6e:0x281249",
                    "0xee6648:0xffdd9b:0x54174a",
                    "0x198c83:0x90f1df:0x193052",
                ]
                c0, c1, c2 = palettes[i].split(":")
                expr = f"gradients=size=360x640:rate=24:c0={c0}:c1={c1}:c2={c2}:n=3:type=spiral:speed=0.07:seed={41 + i}"
                run(
                    "ffmpeg",
                    "-v",
                    "error",
                    "-f",
                    "lavfi",
                    "-i",
                    expr,
                    "-t",
                    "8",
                    "-threads",
                    "1",
                    "-vf",
                    "format=yuv420p",
                    "-c:v",
                    "libx264",
                    str(src),
                )
                a.duration = transcode(
                    src, settings.MEDIA_ROOT / "hls" / str(a.pk), 180
                )
                a.save()
                j.videos.add(a)
