from django.core.management.base import BaseCommand
from django.conf import settings
from django.utils.timezone import now
from datetime import timedelta
from jobs.models import Company, Profile, User
from jobs.store_review import REVIEW_TENANT


class Command(BaseCommand):
    def handle(self, **kwargs):
        if not settings.SANDBOX:
            return
        keys = list(
            Profile.objects.filter(
                sandbox__isnull=False, created__lt=now() - timedelta(hours=3)
            ).exclude(sandbox=REVIEW_TENANT).values_list("sandbox", flat=True)
        )
        Company.objects.filter(sandbox__in=keys).delete()
        User.objects.filter(profile__sandbox__in=keys).delete()
