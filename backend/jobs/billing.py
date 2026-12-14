"""Owner-scoped subscription checkout and signed invoice ledger."""
from datetime import datetime, timedelta, timezone
from http.client import HTTPException
from os import environ
from uuid import UUID
import re

from django.db import transaction, IntegrityError
from django.utils.timezone import now
from django.urls import path
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.response import Response
from rest_framework.permissions import AllowAny
from rest_framework import serializers

from .billing_gateway import StripeGateway, enabled, live
from .models import BillingEvent, Subscription, Membership, Profile
from .billing_models import PaymentState, PostingCredit, VideoBoost
from .views import require, one, audit


@extend_schema(request=dict, responses=dict)
@api_view(["GET", "POST"])
def billing(r):
    if not enabled():
        return Response(status=204 if r.method == "GET" else 404)
    with transaction.atomic():
        p = one(Profile.objects.select_for_update(), user=r.user, sandbox=None, adult=True)
        if p.role == "employer":
            company = serializers.IntegerField(min_value=1, max_value=2**63-1).run_validation(
                r.query_params.get("company")
            )
            one(Membership.objects.select_for_update(), user=r.user, company_id=company,
                owner=True, company__approved=True, company__sandbox=None)
            scope = {"company_id": company}
        else:
            require(p.role == "candidate" and "company" not in r.query_params)
            scope = {"candidate": p}
        price = environ.get(f"VJ_{p.role.upper()}_PRICE", "")
        available = bool(re.fullmatch("price_[A-Za-z0-9]{1,120}", price))
        orders = Subscription.objects.filter(**scope)
        active = orders.filter(ended=False, paid_until__gt=now()).order_by("-paid_until").first()
        if r.method == "GET":
            invoices = BillingEvent.objects.filter(subscription__in=orders, invoice__isnull=False)
            return Response({
                "available": available,
                "subscription": str(active.pk) if active else None,
                "until": active.paid_until if active else None,
                "invoices": list(invoices.order_by("-created", "-pk").values(
                    "invoice", "hosted", "created", "amount_minor", "currency",
                )[:50]),
            }, headers={"Cache-Control": "private, no-store"})
        if r.data.get("action") == "cancel":
            require(active and active.provider_ref and r.data.get("consent") is True
                    and str(active.pk) == r.data.get("subscription"))
            audit(r.user, "billing.cancel_requested", active.pk)
        else:
            require(available and r.data.get("consent") is True)
            if orders.filter(ended=False, provider_ref__isnull=False).exists():
                return Response({"detail": "subscription_exists"}, status=409)
            order = orders.filter(ended=False, created__gt=now()-timedelta(days=1)).first()
            if order and order.price != price:
                return Response({"detail": "checkout_pending"}, status=409)
            if not order:
                order = Subscription.objects.create(**scope, price=price)
                audit(r.user, "billing.checkout", order.pk)
    if r.data.get("action") == "cancel":
        return cancel(active)
    try:
        url = StripeGateway().checkout(account=str(order.pk), approved_price_id=order.price,
                                    idempotency_key=str(order.pk))
    except (ValueError, KeyError, TypeError, OSError, HTTPException, AttributeError):
        return Response({"detail": "checkout_unavailable"}, status=503)
    return Response({"url": url})


def cancel(active):
    try:
        ref = reference(active.provider_ref, "sub")
        result = StripeGateway().request("DELETE", "/v1/subscriptions/" + ref)
        if result["livemode"] is not live() or result["id"] != ref or result["status"] != "canceled":
            raise ValueError()
    except (ValueError, KeyError, TypeError, OSError, HTTPException, AttributeError):
        return Response({"detail": "cancellation_unavailable"}, status=503)
    # Access changes only on a verified deletion event.
    return Response({"pending": True}, status=202)


def reference(value, prefix):
    if not re.fullmatch(prefix + "_[a-zA-Z0-9]{1,120}", value):
        raise ValueError()
    return value


@transaction.atomic
def apply_event(event):
    kind = event["type"]
    if kind == "charge.refunded":
        obj = event["data"]["object"]
        if obj.get("refunded") is True and not obj.get("invoice") and obj.get("payment_intent"):
            payment = reference(obj["payment_intent"], "pi")
            receipt, _ = PaymentState.objects.select_for_update().get_or_create(payment=payment)
            if receipt.refunded is None:
                receipt.refunded = now()
                receipt.save(update_fields=["refunded"])
            VideoBoost.objects.filter(payment=payment).update(paused=True, expires=receipt.refunded)
            PostingCredit.objects.filter(payment=payment, refunded=None).update(refunded=receipt.refunded)
            # Previously used credits stay linked to their original job for manual reconciliation.
            return
        if obj.get("invoice") and obj.get("refunded") is True:
            invoice = reference(obj["invoice"], "in")
            receipt = BillingEvent.objects.filter(invoice=invoice).first()
            if receipt is None:
                # A refund can race invoice delivery. Ask the provider to retry.
                raise ValueError()
            order = Subscription.objects.select_for_update().get(pk=receipt.subscription_id)
            key = reference(event["id"], "evt")
            _, created = BillingEvent.objects.get_or_create(event=key, subscription=order)
            if created and not BillingEvent.objects.filter(
                subscription=order, invoice__isnull=False, created__gt=receipt.created
            ).exists():
                order.paid_until = None
                order.save(update_fields=["paid_until"])
        return
    if kind in ("checkout.session.completed", "checkout.session.async_payment_succeeded"):
        obj = event["data"]["object"]
        if obj.get("payment_status") == "paid":
            metadata = obj.get("metadata") or {}
            if metadata.get("boost") or metadata.get("posting"):
                if metadata.get("boost") and metadata.get("posting"):
                    raise ValueError()
                payment = reference(obj["payment_intent"], "pi")
                receipt, _ = PaymentState.objects.select_for_update().get_or_create(payment=payment)
                if receipt.refunded is not None:
                    return
            boosts.settle(obj)
            paid_posting(obj)
        return
    if kind not in ("customer.subscription.deleted", "invoice.paid"):
        return
    obj = event["data"]["object"]
    paid = kind == "invoice.paid"
    data = obj["subscription_details"] if paid else obj
    if not data or not data.get("metadata", {}).get("videojob"):
        return
    ref = reference(obj["subscription"] if paid else obj["id"], "sub")
    order = Subscription.objects.select_for_update().get(pk=UUID(data["metadata"]["videojob"]))
    if order.provider_ref and order.provider_ref != ref:
        raise ValueError()
    key = reference(event["id"], "evt")
    if BillingEvent.objects.filter(event=key, subscription=order).exists():
        return
    order.provider_ref = ref
    fields = {}
    if paid:
        invoice = reference(obj["id"], "in")
        if BillingEvent.objects.filter(subscription=order, invoice=invoice).exists():
            return
        line, = obj["lines"]["data"]
        if (obj["lines"]["has_more"] or obj["status"] != "paid"
                or obj["paid_out_of_band"] or line["price"]["id"] != order.price
                or line["quantity"] != 1 or line["type"] != "subscription"
                or not re.fullmatch("[a-z]{3}", obj["currency"])):
            raise ValueError()
        end = datetime.fromtimestamp(line["period"]["end"], tz=timezone.utc)
        if not order.paid_until or end > order.paid_until:
            order.paid_until = end
        url = obj["hosted_invoice_url"] or ""
        if url and (len(url) > 2048 or not url.startswith("https://invoice.stripe.com/")):
            raise ValueError()
        fields = dict(invoice=invoice, amount_minor=obj["amount_paid"],
                      currency=obj["currency"], hosted=url)
    else:
        order.ended = True
    order.save()
    BillingEvent.objects.create(subscription=order, event=key, **fields)


@extend_schema(request=dict, responses={204: None})
@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def webhook(r):
    if not enabled():
        return Response(status=404)
    try:
        event = StripeGateway().verify(raw=r.body, signature=r.headers.get("Stripe-Signature", ""))
        apply_event(event)
    except (TypeError, AttributeError, KeyError, ValueError, IntegrityError,
            Subscription.DoesNotExist, OverflowError, OSError):
        return Response(status=400)
    return Response(status=204)


from . import boosts
from .entitlements import plan, buy_posting, paid_posting

urlpatterns = [
    path("api/boosts/", boosts.checkout),
    path("api/plan/buy/", buy_posting),
    path("api/plan/", plan),
    path("api/billing/", billing),
    path("api/billing/webhook/", webhook),
]
