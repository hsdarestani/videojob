"""Provision two isolated review identities using credentials supplied over stdin."""

import json
import sys

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from jobs.models import Company, Device, Job, Membership, Profile, User
from jobs.store_review import REVIEW_ACCOUNTS, REVIEW_CONSENT, REVIEW_TENANT, reviewer
from .clips import attach_study


VACANCIES = (
    ("Motion Designer", "Berlin", "DE", "Gestalte bewegte Markenwelten für ein Berliner Studio.", 54000),
    ("Barista", "Wien", "AT", "Betreue Gäste und bereite Spezialitätenkaffee zu.", 32500),
    ("Product Designer", "Zürich", "CH", "Design accessible tools for local transport operators.", 91000),
)


class Command(BaseCommand):
    help = "Create or verify the synthetic VideoJob store-review workspace."

    def add_arguments(self, parser):
        parser.add_argument("--rotate", action="store_true", help="Rotate the two review passwords and revoke device sessions.")

    def handle(self, *, rotate, **kwargs):
        try:
            passwords = json.loads(sys.stdin.read(2048))
            if not isinstance(passwords, dict) or set(passwords) != set(REVIEW_ACCOUNTS):
                raise ValueError
            if any(not isinstance(value, str) or not 24 <= len(value) <= 128 for value in passwords.values()):
                raise ValueError
            if len(set(passwords.values())) != len(REVIEW_ACCOUNTS):
                raise ValueError
        except (ValueError, TypeError):
            raise CommandError("Provide distinct, high-entropy reviewer passwords over stdin.") from None

        with transaction.atomic():
            for role, username in REVIEW_ACCOUNTS.items():
                user, created = User.objects.select_for_update().get_or_create(
                    username=username, defaults={"email": username, "is_active": False},
                )
                if created:
                    Profile.objects.create(
                        user=user, role=role, sandbox=REVIEW_TENANT, adult=True,
                        consent_version=REVIEW_CONSENT, profession="Designer",
                        city="Berlin", employment="full",
                    )
                if not reviewer(user) or user.profile.role != role:
                    raise CommandError("A reviewer identifier belongs to another account.")
                if created or rotate:
                    try:
                        validate_password(passwords[role], user)
                    except ValidationError:
                        raise CommandError("A supplied reviewer password failed validation.") from None
                    user.set_password(passwords[role])
                    user.save(update_fields=["password"])
                    Device.objects.filter(user=user).delete()
                elif not user.check_password(passwords[role]):
                    raise CommandError("An existing reviewer password differs. Explicit rotation is required.")

            employer = User.objects.get(username=REVIEW_ACCOUNTS["employer"])
            company, _ = Company.objects.get_or_create(
                sandbox=REVIEW_TENANT, name="Kern Studio",
                defaults={"approved": True, "locations": ["Berlin", "Wien", "Zürich"],
                          "description": "Fiktives Studio für die Prüfung von VideoJob."},
            )
            if not company.approved:
                raise CommandError("The review workspace is suspended.")
            Membership.objects.get_or_create(user=employer, company=company, defaults={"owner": True})

        for index, (title, city, country, description, salary) in enumerate(VACANCIES):
            with transaction.atomic():
                company = Company.objects.select_for_update().get(pk=company.pk)
                vacancy, _ = Job.objects.get_or_create(
                    company=company, title=title,
                    defaults={"city": city, "country": country, "description": description,
                              "employment": "full", "salary": salary,
                              "currency": "CHF" if country == "CH" else "EUR"},
                )
                if not vacancy.videos.exists():
                    attach_study(vacancy, employer, index)

        User.objects.filter(profile__sandbox=REVIEW_TENANT, username__in=REVIEW_ACCOUNTS.values()).update(is_active=True)
        self.stdout.write("VideoJob store-review workspace verified.")
