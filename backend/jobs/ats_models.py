"""Append-only recruiter annotations and attributed spend snapshots."""

from django.db import models as m
from .models import Asset, Application, Job, Record, User


class ReviewRevision(Record):
    application = m.ForeignKey(Application, m.CASCADE)
    document = m.ForeignKey(Asset, m.CASCADE, null=True)
    author = m.ForeignKey(User, m.SET_NULL, null=True)
    text = m.CharField(max_length=2000)


class SpendRevision(Record):
    job = m.ForeignKey(Job, m.CASCADE)
    author = m.ForeignKey(User, m.SET_NULL, null=True)
    amount = m.DecimalField(max_digits=12, decimal_places=2)
    currency = m.CharField(max_length=3)


class SandboxConnection(Record):
    company = m.OneToOneField("Company", m.CASCADE)


class SandboxCandidate(Record):
    connection = m.ForeignKey(SandboxConnection, m.CASCADE)
    reference = m.CharField(max_length=64)

    class Meta:
        unique_together = ("connection", "reference")


class SandboxSubmission(Record):
    candidate = m.ForeignKey(SandboxCandidate, m.CASCADE)
    application = m.OneToOneField(Application, m.CASCADE)
    status = m.CharField(max_length=32)
    updated = m.DateTimeField(auto_now=True)
