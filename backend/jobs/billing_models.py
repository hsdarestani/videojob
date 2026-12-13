from uuid import uuid4
from django.db import models as m
from .models import Record, Profile, Company


class Subscription(Record):
    id = m.UUIDField(primary_key=True, default=uuid4, editable=False)
    candidate = m.ForeignKey(Profile, m.CASCADE, null=True)
    company = m.ForeignKey(Company, m.CASCADE, null=True)
    price = m.CharField(max_length=128)
    provider_ref = m.CharField(max_length=128, unique=True, null=True)
    paid_until = m.DateTimeField(null=True)
    ended = m.BooleanField(default=False)

    class Meta:
        constraints = [
            m.CheckConstraint(
                condition=(m.Q(candidate=None, company__isnull=False)
                           | m.Q(company=None, candidate__isnull=False)),
                name="single_billing_account",
            )
        ]


class BillingEvent(Record):
    subscription = m.ForeignKey(Subscription, m.CASCADE)
    event = m.CharField(max_length=128, unique=True)
    invoice = m.CharField(max_length=128, unique=True, null=True)
    amount_minor = m.PositiveBigIntegerField(null=True)
    currency = m.CharField(max_length=3, blank=True)
    hosted = m.URLField(max_length=2048, blank=True)


class PostingPackage(Record):
    company = m.OneToOneField(Company, m.CASCADE)
    contract = m.CharField(max_length=100)
    extra = m.PositiveIntegerField()
    expires = m.DateTimeField()
    approved = m.BooleanField(default=False)


class Voucher(Record):
    code = m.CharField(max_length=64, unique=True)
    capacity = m.PositiveIntegerField()
    redeemed = m.PositiveIntegerField(default=0, editable=False)
    expires = m.DateTimeField()
    enabled = m.BooleanField(default=False)


class PostingCredit(Record):
    company = m.ForeignKey(Company, m.CASCADE)
    voucher = m.ForeignKey(Voucher, m.PROTECT, null=True)
    payment = m.CharField(max_length=128, unique=True, null=True)
    job = m.OneToOneField("jobs.Job", m.SET_NULL, null=True)
    spent = m.DateTimeField(null=True)
    refunded = m.DateTimeField(null=True)

    class Meta:
        constraints = [
            m.UniqueConstraint(fields=["company", "voucher"], name="one_voucher_per_company")
        ]


class PostingUse(Record):
    company = m.ForeignKey(Company, m.CASCADE)
    job = m.OneToOneField("jobs.Job", m.SET_NULL, null=True)
    source = m.CharField(max_length=20)


def premium(**scope):
    from django.utils.timezone import now
    from .billing_gateway import enabled
    return enabled() and Subscription.objects.filter(
        **scope, ended=False, provider_ref__isnull=False, paid_until__gt=now()
    ).exists()
class VideoBoost(Record):
    id = m.UUIDField(primary_key=True, default=uuid4, editable=False)
    job = m.ForeignKey("jobs.Job", m.CASCADE)
    company = m.ForeignKey(Company, m.CASCADE)
    price = m.CharField(max_length=128)
    hours = m.PositiveIntegerField()
    session = m.CharField(max_length=128, unique=True, null=True)
    payment = m.CharField(max_length=128, unique=True, null=True)
    expires = m.DateTimeField(null=True)
    paused = m.BooleanField(default=False)


class PaymentState(m.Model):
    # Durable test-mode payment tombstone prevents delayed checkout events
    # from reactivating a fully refunded one-off purchase.
    payment = m.CharField(max_length=128, primary_key=True)
    refunded = m.DateTimeField(null=True)
