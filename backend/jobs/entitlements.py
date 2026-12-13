"""Explicit catalog limits. No defaults for commercially undecided terms."""
import re
from os import environ
from django.conf import settings
from django.db import transaction
from django.db.models import F
from django.utils.timezone import now
from rest_framework import serializers
from rest_framework.decorators import api_view
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from drf_spectacular.utils import extend_schema

from .billing_models import PostingCredit, PostingPackage, PostingUse, Voucher
from .models import Company, Profile, Membership
from .views import require, one, audit


def limit():
    from .billing_gateway import live
    if live():
        value = environ.get("VJ_FREE_POSTINGS", "")
        return int(value) if re.fullmatch("[0-9]{1,8}", value) else None
    value = environ.get("VJ_TEST_FREE_POSTINGS", "")
    if settings.DEV and not settings.SANDBOX and value.isdecimal() and len(value) <= 8:
        return int(value)


def remaining(company):
    extra = PostingPackage.objects.filter(
        company=company, approved=True, expires__gt=now()
    ).values_list("extra", flat=True).first() or 0
    used = PostingUse.objects.filter(company=company, source__in=["basic", "contract"]).count()
    return max(0, limit() - used), max(0, extra - max(0, used - limit()))


@transaction.atomic
def consume(job, actor):
    if limit() is None or job.company.sandbox is not None:
        return
    company = one(Company.objects.select_for_update(), pk=job.company_id, approved=True)
    if PostingUse.objects.filter(job=job).exists():
        return
    basic, extra = remaining(company)
    source = "basic" if basic else "contract"
    if not basic and not extra:
        credit = PostingCredit.objects.select_for_update().filter(
            company=company, spent=None, refunded=None
        ).order_by("created", "pk").first()
        if not credit:
            raise PermissionDenied("posting_limit")
        credit.job = job
        credit.spent = now()
        credit.save(update_fields=["job", "spent"])
        source = "voucher" if credit.voucher_id else "payment"
    usage = PostingUse.objects.create(job=job, company=company, source=source)
    audit(actor, "posting." + source, usage.pk)


def owner(r):
    company_id = serializers.IntegerField(min_value=1, max_value=2**63-1).run_validation(
        r.query_params.get("company")
    )
    company = one(Company.objects.select_for_update(), pk=company_id, sandbox=None, approved=True)
    one(Membership.objects.select_for_update(), company=company, user=r.user, owner=True)
    return company


@extend_schema(request=dict, responses=dict)
@api_view(["GET", "POST"])
@transaction.atomic
def plan(r):
    if limit() is None:
        return Response(status=204 if r.method == "GET" else 404)
    p = one(Profile, user=r.user, sandbox=None, adult=True)
    if p.role == "candidate":
        require(r.method == "GET" and "company" not in r.query_params)
        return Response({"tier": "basic"})
    require(p.role == "employer")
    company = owner(r)
    if r.method == "POST":
        code = serializers.CharField(max_length=64).run_validation(r.data.get("code"))
        voucher = Voucher.objects.select_for_update().filter(code=code, enabled=True).first()
        if not voucher or voucher.expires <= now():
            return Response({"detail": "invalid_voucher"}, status=400)
        if not PostingCredit.objects.filter(company=company, voucher=voucher).exists():
            if not Voucher.objects.filter(pk=voucher.pk, redeemed__lt=F("capacity"),
                                          expires__gt=now()).update(redeemed=F("redeemed")+1):
                return Response({"detail": "invalid_voucher"}, status=400)
            credit = PostingCredit.objects.create(company=company, voucher=voucher)
            audit(r.user, "voucher.redeem", credit.pk)
    basic, extra = remaining(company)
    return Response({"tier": "employer", "purchase": bool(posting_price()), "basic": basic, "contract": extra,
                     "credits": PostingCredit.objects.filter(company=company, spent=None, refunded=None).count()})


def posting_price():
    import re
    from .billing_gateway import enabled
    price = environ.get("VJ_POSTING_PRICE", "")
    if enabled() and limit() is not None and re.fullmatch("price_[A-Za-z0-9]{1,120}", price):
        return price


@extend_schema(request=dict, responses=dict)
@api_view(["POST"])
def buy_posting(r):
    from django.core import signing
    from http.client import HTTPException
    from .billing_gateway import StripeGateway
    price = posting_price()
    require(price and r.data.get("consent") is True)
    attempt = serializers.UUIDField().run_validation(r.data.get("attempt"))
    with transaction.atomic():
        one(Profile, user=r.user, sandbox=None, adult=True, role="employer")
        company = owner(r)
        audit(r.user, "posting.checkout", company.pk)
    # Stable signature and key across retries. The provider signs payment confirmation.
    metadata = signing.Signer(salt="posting").sign_object([company.pk, price, str(attempt)])
    try:
        url = StripeGateway().checkout(account=metadata, approved_price_id=price,
                                    idempotency_key=f"posting-{company.pk}-{attempt}", posting=True)
    except (ValueError, KeyError, TypeError, OSError, HTTPException, AttributeError):
        return Response({"detail": "checkout_unavailable"}, status=503)
    return Response({"url": url})


def paid_posting(obj):
    from django.core import signing
    import re
    metadata = obj.get("metadata") or {}
    if not metadata.get("posting"):
        return
    try:
        company, price, attempt = signing.Signer(salt="posting").unsign_object(metadata["posting"])
    except signing.BadSignature as exc:
        raise ValueError() from exc
    if (price != posting_price() or obj["mode"] != "payment" or obj["payment_status"] != "paid"
            or obj["amount_total"] <= 0 or not re.fullmatch("pi_[a-zA-Z0-9]{1,120}", obj["payment_intent"])):
        raise ValueError()
    tenant = Company.objects.select_for_update().filter(pk=company, approved=True, sandbox=None).first()
    if not tenant:
        raise ValueError()
    PostingCredit.objects.get_or_create(payment=obj["payment_intent"], company=tenant)
