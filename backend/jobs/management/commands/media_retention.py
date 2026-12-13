"""Reconcile abandoned workers and expired quarantines under an explicit retention window."""

from datetime import timedelta

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils.timezone import now

from jobs.media import erase
from jobs.models import Asset, Audit


class Command(BaseCommand):
    help = (
        "Dry-run unless --apply. Age is measured from upload, never from last download."
    )

    def add_arguments(self, parser):
        parser.add_argument("--hours", type=int, required=True)
        parser.add_argument("--batch", type=int, default=50)
        parser.add_argument("--apply", action="store_true")

    def handle(self, *, hours, batch, apply, **kwargs):
        if not 1 <= hours <= 87600 or not 1 <= batch <= 500:
            raise CommandError("Use 1–87600 hours and a batch of 1–500")
        cutoff = now() - timedelta(hours=hours)
        expired = Asset.objects.filter(
            created__lt=cutoff,
            state__in=["quarantine", "queued", "processing"],
            approved=False,
            application__isnull=True,
            job__isnull=True,
        ).order_by("created", "pk")
        removed = isolated = 0
        for pk in list(expired.values_list("pk", flat=True)[:batch]):
            with transaction.atomic():
                a = expired.select_for_update(of=("self",)).filter(pk=pk).first()
                if not a:
                    continue
                if a.state == "quarantine":
                    removed += 1
                    if apply:
                        erase(a)
                        a.delete()
                        Audit.objects.create(action="asset.expire", reference=str(pk))
                else:
                    # Do not delete on the same pass that first marks a stale worker.
                    isolated += 1
                    if apply:
                        a.state = "quarantine"
                        a.save(update_fields=["state"])
                        Audit.objects.create(action="asset.stale", reference=str(pk))
        mode = "applied" if apply else "dry-run"
        self.stdout.write(f"{mode} expire={removed} isolate={isolated}")
