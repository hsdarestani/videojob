"""Private hiring records. A draft becomes immutable on first delivery."""

from uuid import uuid4

from django.db import models as m
from .models import Application, Company, Record, User


class InterviewOptOut(Record):
    user = m.OneToOneField(User, m.CASCADE)


class Agreement(Record):
    application = m.ForeignKey(Application, m.CASCADE)
    author = m.ForeignKey(User, m.SET_NULL, null=True)
    reference = m.UUIDField(default=uuid4, unique=True, editable=False)
    terms = m.TextField()
    digest = m.CharField(max_length=64)
    delivered = m.DateTimeField(null=True)
    acknowledged = m.DateTimeField(null=True)
    consented = m.DateTimeField(null=True)
    voided = m.DateTimeField(null=True)
    envelope = m.CharField(max_length=128, unique=True, null=True)
    signing_url = m.URLField(max_length=800, blank=True, default="", db_default="")
    signed = m.DateTimeField(null=True)
    evidence_digest = m.CharField(max_length=64, blank=True)


class ContractTemplate(Record):
    company = m.ForeignKey(Company, m.CASCADE)
    country = m.CharField(max_length=2)
    title = m.CharField(max_length=100)
    body = m.TextField(max_length=16000)

    class Meta:
        unique_together = ("company", "country", "title")


class HireFeedback(Record):
    # Private to the candidate. Never included in recruiter cards or public reviews.
    application = m.OneToOneField(Application, m.CASCADE)
    score = m.PositiveSmallIntegerField()
    comment = m.TextField(blank=True)
