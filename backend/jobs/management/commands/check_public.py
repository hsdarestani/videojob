"""Refuse public startup against a preview database or unavailable inspection service."""
from os import environ

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from jobs.identity import public_policy
from jobs.models import Company, Profile, User
from jobs.scanner import ready


class Command(BaseCommand):
    def handle(self, **options):
        if not public_policy() or environ.get("VJ_PRIVATE_SCANNER") != "1":
            raise CommandError("Public policy, sender or inspection configuration incomplete")
        if (settings.EMAIL_USE_TLS == settings.EMAIL_USE_SSL or not settings.EMAIL_HOST_USER
                or environ.get("VJ_SENDER_VERIFIED") != "1"):
            raise CommandError("Authenticated mail submission required")
        if (
            User.objects.filter(username="studio@example.invalid", is_active=True).exists()
            or Profile.objects.filter(sandbox__isnull=False, user__is_active=True).exists()
            or Company.objects.filter(
                approved=True, membership__user__username="studio@example.invalid"
            ).exists()
        ):
            raise CommandError("Retire synthetic accounts and listings before opening registration")
        if not ready():
            raise CommandError("Upload inspection unavailable")
        self.stdout.write("Public configuration checks passed")
