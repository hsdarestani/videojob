"""Owner checkout. The signed session is bound to a single order."""
from datetime import timedelta
from http.client import HTTPException
from os import environ
import re
from django.db import transaction
from django.utils.timezone import now
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.decorators import api_view
from rest_framework.response import Response
from .billing_gateway import enabled, StripeGateway, live
from .billing_models import VideoBoost
from .discovery import available
from .entitlements import owner
from .models import Profile
from .views import require, one, audit


def settings():
    price = environ.get("VJ_BOOST_PRICE", "")
    if enabled() and re.fullmatch("price_[A-Za-z0-9]{1,120}", price):
        try:
            hours = int(environ["VJ_BOOST_HOURS"])
            spacing = int(environ["VJ_SPONSOR_INTERVAL"])
        except (ValueError, KeyError):
            return
        if 1 <= hours <= 8760 and 2 <= spacing <= 25:
            return price, hours, spacing


def playable(q):
    return q.filter(videos__kind="job", videos__approved=True, videos__state="ready").distinct()


@extend_schema(request=dict, responses=dict)
@api_view(["GET", "POST"])
def checkout(r):
    config = settings()
    if not config:
        return Response(status=204 if r.method == "GET" else 404)
    price, hours, _ = config
    with transaction.atomic():
        p = one(Profile, user=r.user, sandbox=None, adult=True, role="employer")
        company = owner(r)
        jobs = playable(available(p).filter(company=company))
        active = VideoBoost.objects.filter(company=company, expires__gt=now())
        if r.method == "GET":
            return Response({
                "hours": hours,
                "jobs": list(jobs.exclude(id__in=active.values("job")).values("id", "title")[:100]),
                "paid": list(active.values("job__title", "expires", "paused")[:100]),
            })
        require(r.data.get("consent") is True)
        pk = serializers.IntegerField(min_value=1, max_value=2**63-1).run_validation(r.data.get("job"))
        job = one(jobs, pk=pk)
        if active.filter(job=job).exists():
            return Response({"detail": "boost_exists"}, status=409)
        order = VideoBoost.objects.filter(
            company=company, job=job, payment=None, created__gt=now()-timedelta(days=1)
        ).first()
        if not order:
            order = VideoBoost.objects.create(company=company, job=job, price=price, hours=hours)
            audit(r.user, "boost.checkout", order.pk)
        require(not order.paused and order.price == price and order.hours == hours)
    try:
        session, url = StripeGateway().checkout(
            account=str(order.pk), approved_price_id=order.price,
            idempotency_key="boost-" + str(order.pk), boost=True,
        )
        prefix = "cs_live_" if live() else "cs_test_"
        if not re.fullmatch(prefix + r"[a-zA-Z0-9]{1,120}", session):
            raise ValueError()
        VideoBoost.objects.filter(pk=order.pk, session=None).update(session=session)
        if not VideoBoost.objects.filter(pk=order.pk, session=session).exists():
            raise ValueError()
    except (ValueError, KeyError, TypeError, OSError, HTTPException, AttributeError):
        return Response({"detail": "checkout_unavailable"}, status=503)
    return Response({"url": url})


def settle(obj):
    from uuid import UUID
    key = (obj.get("metadata") or {}).get("boost")
    if not key:
        return
    order = VideoBoost.objects.select_for_update().filter(pk=UUID(key)).first()
    if (not order or not order.session or order.session != obj["id"]
            or obj["mode"] != "payment" or obj["payment_status"] != "paid"
            or obj["amount_total"] <= 0 or not re.fullmatch("pi_[a-zA-Z0-9]{1,120}", obj["payment_intent"])
            or obj["metadata"].get("posting")):
        raise ValueError()
    if order.payment:
        if order.payment != obj["payment_intent"]:
            raise ValueError()
        return
    order.payment = obj["payment_intent"]
    order.expires = now() + timedelta(hours=order.hours)
    order.save(update_fields=["payment", "expires"])


def promote(rows, p, offset):
    """Move only matched videos up within their own organic window. Never duplicate."""
    config = settings()
    if not config or p.sandbox or not p.adult or not p.profession.strip():
        return
    _, _, spacing = config
    paid = set(VideoBoost.objects.filter(
        job__in=playable(available(p).filter(pk__in=[j.pk for j in rows], title__icontains=p.profession.strip())),
        paused=False, payment__isnull=False, expires__gt=now(),
    ).values_list("job_id", "company_id"))
    for slot in range((-offset) % spacing, len(rows), spacing):
        for i in range(slot + 1, min(slot + spacing, len(rows))):
            job = rows[i]
            if ((job.pk, job.company_id) in paid and (job.remote or (
                    job.city and job.city.casefold() in
                    {c.casefold() for c in [p.city, *p.preferences.get("cities", [])]}))):
                rows.insert(slot, rows.pop(i))
                job.sponsored = True
                break
