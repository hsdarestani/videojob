"""Shared recruiter work. No changes to a candidate's own CV or application."""

from decimal import Decimal, ROUND_HALF_UP

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import serializers as s
from rest_framework.decorators import api_view

from .hiring import INACTIVE, private
from .media import DOCUMENTS
from .models import Job, Membership, ReviewRevision, SpendRevision
from .views import audit, one, permitted, require, role, valid


class Edit(s.Serializer):
    version = s.IntegerField(min_value=0)
    text = s.CharField(max_length=2000)


class Spend(s.Serializer):
    version = s.IntegerField(min_value=0)
    amount = s.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal(0))
    currency = s.CharField(max_length=3)


def grant(user, company):
    return one(Membership.objects.select_for_update(), user=user, company=company)


@extend_schema(request=Edit, responses=dict)
@api_view(["GET", "POST"])
@transaction.atomic
def collaboration(r, pk):
    p = role(r.user, "employer")
    require(p.adult)
    app = one(
        permitted(r.user).select_for_update(of=("self",)).filter(
            candidate__is_active=True,
            candidate__profile__adult=True,
            candidate__profile__sandbox=p.sandbox,
            job__company__sandbox=p.sandbox,
            anonymous=False,
        ).exclude(status__in=INACTIVE),
        pk=pk,
    )
    grant(r.user, app.job.company)
    document = None
    if "document" in r.query_params:
        asset = s.UUIDField().run_validation(r.query_params["document"])
        document = one(
            app.documents.select_for_update(of=("self",)),
            pk=asset,
            owner=app.candidate,
            kind__in=DOCUMENTS,
            approved=True,
            state="ready",
        )
    revisions = ReviewRevision.objects.filter(
        application=app, document=document
    ).order_by("-pk")
    if r.method == "POST":
        data = valid(Edit, r).validated_data
        if data["version"] != (revisions.values_list("pk", flat=True).first() or 0):
            return private({"detail": "Refresh before editing"}, 409)
        item = ReviewRevision.objects.create(
            application=app, document=document, author=r.user, text=data["text"]
        )
        audit(r.user, "ats.revision", item.pk)
    if "before" in r.query_params and r.method == "GET":
        cursor = s.IntegerField(min_value=1, max_value=2**63 - 1).run_validation(
            r.query_params["before"]
        )
        revisions = revisions.filter(pk__lt=cursor)
    rows = list(revisions[:21])
    return private({
        "revisions": [
            dict(id=row.pk, text=row.text, mine=row.author_id == r.user.pk, created=row.created)
            for row in rows[:20]
        ],
        "more": len(rows) > 20,
    })


@extend_schema(request=Spend, responses=dict)
@api_view(["GET", "POST"])
@transaction.atomic
def costs(r, pk):
    p = role(r.user, "employer")
    require(p.adult)
    from .offices import jobs_for
    job = one(
        jobs_for(r.user, Job.objects.select_for_update(of=("self",))),
        company__membership__user=r.user,
        company__approved=True,
        company__sandbox=p.sandbox,
        pk=pk,
    )
    member = grant(r.user, job.company)
    latest = SpendRevision.objects.filter(job=job, currency=job.currency).order_by("-pk").first()
    if r.method == "POST":
        require(member.owner)
        data = valid(Spend, r).validated_data
        if data["version"] != (latest.pk if latest else 0) or data["currency"] != job.currency:
            return private({"detail": "Refresh before editing"}, 409)
        latest = SpendRevision.objects.create(
            job=job, author=r.user, amount=data["amount"], currency=job.currency
        )
        audit(r.user, "ats.spend", latest.pk)
    count = job.application_set.count()
    average = None
    if latest and count:
        average = str((latest.amount / count).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))
    return private(dict(
        owner=member.owner, version=latest.pk if latest else 0,
        amount=str(latest.amount) if latest else None, currency=job.currency,
        applications=count, average=average,
    ))
