from django.core.management.base import BaseCommand, CommandError
from jobs.federation import issuer, enabled


class Command(BaseCommand):
    help = "Issue a synthetic test identity proof for a local browser challenge"

    def add_arguments(self, parser):
        parser.add_argument("provider", choices=["apple", "google"])
        parser.add_argument("subject")
        parser.add_argument("challenge")

    def handle(self, provider, subject, challenge, **kwargs):
        if not enabled() or not subject.strip() or len(subject) > 128:
            raise CommandError("Provide a synthetic subject and enable the local fixture")
        return issuer().sign_object(dict(provider=provider, sub=subject, challenge=challenge))
