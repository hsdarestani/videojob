import os
from django.core.management.base import BaseCommand, CommandError
from django.contrib.auth.models import User
from django.conf import settings
from jobs.models import Company, Membership, Job, Profile


class Command(BaseCommand):
    help = "Seed isolated synthetic vacancies. Never use with real accounts."

    def handle(self, **kwargs):
        if not settings.DEV and os.getenv("VJ_SANDBOX") != "1":
            raise CommandError("sandbox only")
        pw = os.getenv("VJ_DEMO_PASSWORD")
        user, created = User.objects.get_or_create(
            username="studio@example.invalid",
            defaults={"email": "studio@example.invalid"},
        )
        if created:
            user.set_password(pw)
            user.save()
            Profile.objects.create(
                user=user, role="employer", adult=True, consent_version="synthetic"
            )
        elif not user.membership_set.filter(company__name="Kern Studio").exists():
            raise CommandError("Name in use")
        for name, city, country, title, description, pay in [
            (
                "Kern Studio",
                "Berlin",
                "DE",
                "Motion Designer",
                "Entwirf bewegte Identitäten für Musik und Kultur. Zwei Tage im Studio in Berlin Mitte.",
                54000,
            ),
            (
                "Morgenrot",
                "Wien",
                "AT",
                "Barista",
                "Spezialitätenkaffee, eigene Rösterei und ein freier Sonntag. Willkommen in Neubau.",
                33500,
            ),
            (
                "Alpwerk",
                "Zürich",
                "CH",
                "Product Designer",
                "Design accessible tools for local transport operators. Hybrid, 32 hours per week.",
                91000,
            ),
        ]:
            company, _ = Company.objects.get_or_create(
                name=name, sandbox=None, defaults=dict(approved=True, locations=[city])
            )
            Membership.objects.get_or_create(
                company=company, user=user, defaults=dict(owner=True)
            )
            vacancy, _ = Job.objects.get_or_create(
                company=company,
                title=title,
                defaults=dict(
                    city=city,
                    country=country,
                    description=description,
                    salary=pay,
                    currency="CHF" if country == "CH" else "EUR",
                    employment="full" if city != "Zürich" else "part",
                ),
            )
            if vacancy.lat is None and vacancy.lon is None:
                vacancy.lat, vacancy.lon = {
                    "Berlin": (52.52, 13.405),
                    "Wien": (48.208, 16.373),
                    "Zürich": (47.377, 8.541),
                }[city]
                vacancy.save(update_fields=["lat", "lon"])
