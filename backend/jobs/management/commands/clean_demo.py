from django.core.management.base import BaseCommand, CommandError
from django.conf import settings
from django.utils.timezone import now
from datetime import timedelta
from jobs.models import Company, Profile, User


class Command(BaseCommand):
    def handle(self, **kwargs):
        if not settings.SANDBOX:
            raise CommandError("Sandbox only")
        keys = list(
            Profile.objects.filter(
                sandbox__isnull=False, created__lt=now() - timedelta(hours=3)
            ).values_list("sandbox", flat=True)
        )
        Company.objects.filter(sandbox__in=keys).delete()
        User.objects.filter(profile__sandbox__in=keys).delete()
