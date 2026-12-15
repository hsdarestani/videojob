"""Explicitly non-commercial product and identity demonstrations.

This module never writes to the real billing, entitlement, sponsorship, or
identity-check tables and never accepts payment details or identity documents.
"""
from datetime import timedelta
from django.conf import settings
from django.contrib import admin
from django.db import transaction
from django.utils.timezone import now
from drf_spectacular.utils import extend_schema
from rest_framework import serializers as s
from rest_framework.decorators import api_view
from rest_framework.response import Response
from .models import Record, Profile, Company, Membership, Job
from .views import require, one, audit, valid

# Illustrative EUR cents, not a commercial offer.
CATALOG = {
    "boost": ("employer", 900, 1, 1),
    "employer": ("employer", 2900, 30, 5),
    "posting": ("employer", 1200, 0, 1),
    "company": ("employer", 1900, 30, 1),
    "candidate": ("candidate", 900, 30, 1),
    "ai": ("both", 500, 0, 10),
}


from .demo_models import DemoPurchase, DemoInvoice, DemoIdentity


class CommerceAction(s.Serializer):
    action = s.ChoiceField(choices=["checkout", "renew", "cancel", "refund", "use"])
    product = s.ChoiceField(choices=list(CATALOG), required=False)
    purchase = s.UUIDField(required=False)
    invoice = s.UUIDField(required=False)
    attempt = s.UUIDField(required=False)
    job = s.IntegerField(min_value=1, required=False)
    consent = s.BooleanField()


def ledger(profile, company):
    return DemoPurchase.objects.filter(profile=profile, company=company)


def active(purchase):
    return bool(not purchase.cancelled and purchase.remaining > 0 and
                (purchase.expires is None or purchase.expires > now()))


def snapshot(rows, profile, company):
    return {"demo": True, "jobs": list(Job.objects.filter(company=company, suspended=False).values("id", "title")[:100]) if company else [], "catalog": [
        {"product": key, "amount": price, "days": days, "units": units}
        for key, (role, price, days, units) in CATALOG.items() if role in (profile.role, "both")
    ], "purchases": [
        {"id": row.pk, "product": row.product, "amount": row.amount,
         "remaining": row.remaining if active(row) else 0, "active": active(row),
         "expires": row.expires, "cancelled": row.cancelled, "job": row.target_id,
         "invoices": list(row.invoices.order_by("-created").values("id", "amount", "created", "refunded", "period_end"))}
        for row in rows.prefetch_related("invoices").order_by("-created")[:100]
    ]}


@extend_schema(request=CommerceAction, responses=dict)
@api_view(["GET", "POST"])
@transaction.atomic
def commerce(r):
    require(settings.DEV)
    p = one(Profile.objects.select_for_update(), user=r.user, adult=True)
    require(p.sandbox is None)
    company = None
    if p.role == "employer":
        company_id = s.IntegerField(min_value=1).run_validation(r.query_params.get("company"))
        company = one(Membership.objects.select_for_update(), user=r.user, company_id=company_id,
                      owner=True, company__approved=True, company__sandbox=None).company
    else:
        require(p.role == "candidate" and "company" not in r.query_params)
    rows = ledger(p, company)
    if r.method == "POST":
        d = valid(CommerceAction, r).validated_data
        require(d["consent"])
        action = d["action"]
        if action == "checkout":
            product = d.get("product")
            require(product in CATALOG and d.get("attempt"))
            role, price, days, units = CATALOG[product]
            require(role in (p.role, "both"))
            existing = DemoInvoice.objects.filter(pk=d["attempt"], purchase__in=rows).first()
            if existing:
                require(existing.purchase.product == product)
                return Response(snapshot(rows, p, company))
            job = None
            if product == "boost":
                job = one(Job, pk=d.get("job"), company=company, suspended=False)
            require(not DemoInvoice.objects.filter(pk=d["attempt"]).exists())
            require(rows.count() < 100)
            if days > 1:
                require(not any(active(row) for row in rows.filter(product=product)))
            end = now() + timedelta(days=days) if days else None
            item = rows.create(profile=p, company=company, product=product, amount=price, expires=end, remaining=units, target=job)
            DemoInvoice.objects.create(id=d["attempt"], purchase=item, amount=price, units=units, period_end=end)
        else:
            item = one(rows.select_for_update(), pk=d.get("purchase"))
            _, price, days, units = CATALOG[item.product]
            if action == "renew":
                require(days > 1 and d.get("attempt") and not item.cancelled)
                if not DemoInvoice.objects.filter(pk=d["attempt"], purchase=item).exists():
                    require(not DemoInvoice.objects.filter(pk=d["attempt"]).exists())
                    require(item.invoices.count() < 100)
                    item.expires = max(now(), item.expires or now()) + timedelta(days=days)
                    item.remaining = units
                    DemoInvoice.objects.create(id=d["attempt"], purchase=item, amount=price, units=units, period_end=item.expires)
            elif action == "cancel":
                require(days > 1)
                item.cancelled = item.cancelled or now()
            elif action == "refund":
                invoice = one(item.invoices.select_for_update(), pk=d.get("invoice"))
                if not invoice.refunded:
                    invoice.refunded = now()
                    invoice.save(update_fields=["refunded"])
                    # Simulated, immediate refund of the whole invoice; an old
                    # invoice must not remove the access bought by a later one.
                    latest = item.invoices.order_by("-created", "-pk").first()
                    if latest.pk == invoice.pk:
                        item.remaining = 0
                        item.expires = now()
            elif action == "use":
                require(item.product in ("posting", "employer", "ai") and active(item))
                item.remaining -= 1
            item.save()
        audit(r.user, "demo.commerce." + action, item.pk)
    return Response(snapshot(rows, p, company), headers={"Cache-Control": "private, no-store"})


class IdentityAction(s.Serializer):
    action = s.ChoiceField(choices=["submit", "withdraw"])
    scenario = s.ChoiceField(choices=["match", "mismatch"], required=False)
    consent = s.BooleanField()


@extend_schema(request=IdentityAction, responses=dict)
@api_view(["GET", "POST"])
@transaction.atomic
def identity(r):
    require(settings.DEV)
    p = one(Profile.objects.select_for_update(), user=r.user, adult=True)
    require(p.sandbox is None)
    rows = DemoIdentity.objects.filter(profile=p)
    item = rows.first()
    if r.method == "POST":
        d = valid(IdentityAction, r).validated_data
        require(d["consent"])
        if d["action"] == "submit":
            require(d.get("scenario") and (not item or item.state in ("rejected", "revoked")))
            item, _ = rows.update_or_create(profile=p, defaults={"scenario": d["scenario"], "state": "pending"})
        else:
            require(item)
            item.state = "revoked"
            item.save()
        audit(r.user, "demo.identity." + d["action"], item.pk)
    return Response({"demo": True, "state": item.state if item else None,
                     "scenario": item.scenario if item else None}, headers={"Cache-Control": "private, no-store"})


@admin.register(DemoIdentity)
class DemoIdentityAdmin(admin.ModelAdmin):
    list_display = ("id", "profile", "scenario", "state", "updated")
    readonly_fields = ("profile", "scenario", "state", "updated", "created")
    actions = ("approve_demo", "reject_demo", "revoke_demo")
    list_filter = ("state", "scenario")

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def transition(self, request, queryset, before, after):
        with transaction.atomic():
            for item in queryset.select_for_update().filter(state__in=before).exclude(profile__user=request.user):
                item.state = after
                item.save(update_fields=["state", "updated"])
                audit(request.user, "demo.identity." + after, item.pk)

    @admin.action(description="Approve SIMULATED identity")
    def approve_demo(self, request, queryset):
        self.transition(request, queryset, ("pending",), "approved")

    @admin.action(description="Reject SIMULATED identity")
    def reject_demo(self, request, queryset):
        self.transition(request, queryset, ("pending",), "rejected")

    @admin.action(description="Revoke SIMULATED identity")
    def revoke_demo(self, request, queryset):
        self.transition(request, queryset, ("approved", "pending"), "revoked")
