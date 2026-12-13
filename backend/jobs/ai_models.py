"""Metadata only. Neither provider prompts nor returned drafts belong in the ledger."""

from uuid import uuid4

from django.conf import settings
from django.db import models


class AIBudget(models.Model):
    day = models.DateField(primary_key=True)
    reserved_micros = models.PositiveBigIntegerField(default=0)


class AIAttempt(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    created = models.DateTimeField(auto_now_add=True)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, models.SET_NULL, null=True)
    purpose = models.CharField(max_length=32)
    policy = models.CharField(max_length=40)
    vendor = models.CharField(max_length=20)
    model = models.CharField(max_length=100)
    job = models.ForeignKey("jobs.Job", models.SET_NULL, null=True)
    reserved_micros = models.PositiveBigIntegerField()
    input_tokens = models.PositiveIntegerField(null=True)
    output_tokens = models.PositiveIntegerField(null=True)
    state = models.CharField(max_length=24, default="reserved")
    reviewed_at = models.DateTimeField(null=True)

    class Meta:
        indexes = [models.Index(fields=["actor", "created"], name="ai_actor_time")]


class AIAllowance(models.Model):
    actor = models.OneToOneField(settings.AUTH_USER_MODEL, models.CASCADE)
    applications_per_day = models.PositiveIntegerField()
