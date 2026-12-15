"""Refuse public startup against a preview database or unavailable inspection service."""
from os import environ
from uuid import UUID

from django.conf import settings
from django.db.models import F, Q
from django.core.management.base import BaseCommand, CommandError

from jobs.identity import public_policy
from jobs.models import Application, Company, Membership, Profile, User
from jobs.scanner import ready
from jobs.store_review import REVIEW_ACCOUNTS, REVIEW_CONSENT, REVIEW_TENANT


# Exact identities provisioned by the isolated 2026-12-15 presentation seed.
PRESENTATION = UUID("a241e65f-d374-49d8-a157-8edc19612155")
DOMAIN = "@vj-praesentation.invalid"


def presentation_profiles():
    # Only the two presenters have usable passwords. Reject renamed, promoted
    # or reassigned accounts, and never accept a domain alone as proof of tenancy.
    presenters = (
        Q(role="employer", user__username="arbeitgeber" + DOMAIN)
        | Q(role="candidate", user__username="bewerber" + DOMAIN)
    )
    extras = (
        Q(role="employer", user__username__in=[f"firma{i:02}{DOMAIN}" for i in range(1, 15)])
        | Q(role="candidate", user__username__in=[f"talent{i:02}{DOMAIN}" for i in range(1, 40)])
    )
    return Q(
        sandbox=PRESENTATION, adult=True, consent_version="1.0",
        user__email=F("user__username"), user__is_staff=False, user__is_superuser=False,
    ) & (presenters | (extras & Q(user__password__startswith="!")))


def presentation_leaks():
    for model, company, person in (
        (Membership, "company__sandbox", "user__profile__sandbox"),
        (Application, "job__company__sandbox", "candidate__profile__sandbox"),
    ):
        inside = Q(**{company: PRESENTATION})
        member = Q(**{person: PRESENTATION})
        if model.objects.filter((inside & ~member) | (member & ~inside)).exists():
            return True
    return False


class Command(BaseCommand):
    def handle(self, **options):
        if not public_policy() or environ.get("VJ_PRIVATE_SCANNER") != "1":
            raise CommandError("Public policy, sender or inspection configuration incomplete")
        if (settings.EMAIL_USE_TLS == settings.EMAIL_USE_SSL or not settings.EMAIL_HOST_USER
                or environ.get("VJ_SENDER_VERIFIED") != "1"):
            raise CommandError("Authenticated mail submission required")
        if (
            User.objects.filter(username="studio@example.invalid", is_active=True).exists()
            or Profile.objects.filter(sandbox__isnull=False, user__is_active=True).exclude(
                sandbox=REVIEW_TENANT,
                consent_version=REVIEW_CONSENT,
                user__username__in=REVIEW_ACCOUNTS.values(),
                user__is_staff=False, user__is_superuser=False,
            ).exclude(presentation_profiles()).exists()
            or presentation_leaks()
            or Company.objects.filter(
                approved=True, membership__user__username="studio@example.invalid"
            ).exists()
        ):
            raise CommandError("Retire synthetic accounts and listings before opening registration")
        if not ready():
            raise CommandError("Upload inspection unavailable")
        self.stdout.write("Public configuration checks passed")
