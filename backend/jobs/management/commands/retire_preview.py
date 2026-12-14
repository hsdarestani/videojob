"""Deactivate the expiring demo identities before public enrollment."""

from os import environ

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models import Q

from jobs.identity import public_policy
from jobs.models import Company, Device, User
from jobs.scanner import ready
from jobs.store_review import REVIEW_TENANT


class Command(BaseCommand):
    help = "Count or deactivate demo data without deleting records or touching reviewer accounts."

    def add_arguments(self, parser):
        parser.add_argument("--apply", action="store_true", help="Apply only from the prepared public configuration.")

    @transaction.atomic
    def handle(self, *, apply, **kwargs):
        studio = User.objects.filter(username="studio@example.invalid", profile__consent_version="synthetic", profile__sandbox=None)
        temporary = User.objects.filter(profile__sandbox__isnull=False).exclude(profile__sandbox=REVIEW_TENANT)
        candidates = User.objects.filter(
            Q(pk__in=studio) | Q(pk__in=temporary), is_staff=False, is_superuser=False,
        )
        companies = Company.objects.filter(
            Q(sandbox__isnull=False) | Q(membership__user__in=studio, membership__owner=True),
            approved=True,
        ).exclude(sandbox=REVIEW_TENANT).distinct()
        active = candidates.filter(is_active=True)
        self.stdout.write(f"Preview enabled users: {active.count()}. Approved demo companies: {companies.count()}.")
        if not apply:
            return
        if (settings.SANDBOX or not public_policy() or not ready()
                or not settings.EMAIL_HOST_USER or environ.get("VJ_SENDER_VERIFIED") != "1"):
            raise CommandError("Use the prepared public service with approved policy, verified mail and a healthy scanner.")
        company_ids = list(companies.values_list("pk", flat=True))
        account_ids = list(active.select_for_update().values_list("pk", flat=True))
        Company.objects.filter(pk__in=company_ids).update(approved=False)
        User.objects.filter(pk__in=account_ids).update(is_active=False)
        Device.objects.filter(user_id__in=account_ids).delete()
