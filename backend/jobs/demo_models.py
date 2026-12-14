from uuid import uuid4
from django.db import models as m
from .models import Record, Profile, Company, Job

class DemoPurchase(Record):
    id = m.UUIDField(primary_key=True, default=uuid4, editable=False)
    profile = m.ForeignKey(Profile, m.CASCADE)
    company = m.ForeignKey(Company, m.CASCADE, null=True)
    product = m.CharField(max_length=20)
    amount = m.PositiveIntegerField()
    expires = m.DateTimeField(null=True)
    cancelled = m.DateTimeField(null=True)
    remaining = m.PositiveIntegerField(default=0)
    target = m.ForeignKey(Job, m.SET_NULL, null=True)


class DemoInvoice(Record):
    id = m.UUIDField(primary_key=True, default=uuid4, editable=False)
    purchase = m.ForeignKey(DemoPurchase, m.CASCADE, related_name="invoices")
    amount = m.PositiveIntegerField()
    units = m.PositiveIntegerField()
    period_end = m.DateTimeField(null=True)
    refunded = m.DateTimeField(null=True)


class DemoIdentity(Record):
    profile = m.OneToOneField(Profile, m.CASCADE)
    scenario = m.CharField(max_length=16, choices=[("match", "Synthetic match"), ("mismatch", "Synthetic mismatch")])
    state = m.CharField(max_length=12, default="pending")
    updated = m.DateTimeField(auto_now=True)


