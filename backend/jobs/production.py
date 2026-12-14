"""Private production requests. Never charge or auto-publish."""
from django import forms
from os import environ

from django.conf import settings
from django.contrib import admin
from django.db import transaction
from django.utils.timezone import now
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import api_view
from rest_framework.response import Response

from .accounts import field, number
from .models import Asset, Membership, ProductionRequest
from .views import require, audit, one, role


def enabled():
    if settings.DEV:
        return not settings.SANDBOX and settings.PRODUCTION_FIXTURE
    from .identity import public_policy

    return bool(public_policy() and environ.get("VJ_PRODUCTION_TERMS") == settings.LEGAL_APPROVED_VERSION)


def owners():
    return Membership.objects.filter(
        owner=True, company__approved=True, company__sandbox=None,
        user__is_active=True, user__profile__adult=True,
        user__profile__role="employer", user__profile__sandbox=None,
    )


@extend_schema(request=dict, responses=dict)
@api_view(["GET", "POST"])
@transaction.atomic
def requests(r, pk):
    profile = role(r.user, "employer")
    if r.method == "GET" and r.query_params.get("availability") == "1":
        one(Membership, user=r.user, owner=True, company_id=pk,
            company__approved=True, company__sandbox=profile.sandbox)
        return Response({"available": profile.adult and profile.sandbox is None and enabled(),
                         "fixture": settings.DEV}, headers={"Cache-Control": "private, no-store"})
    require(enabled() and profile.adult)
    one(owners().select_for_update(), user=r.user, company_id=pk)
    rows = ProductionRequest.objects.filter(owner=r.user, company_id=pk)
    if r.method == "POST":
        cmd = r.data.get("action")
        if cmd == "create":
            brief = field(r.data, "brief", 1000)
            require(not rows.filter(delivered=None, cancelled=None).exists())
            item = rows.create(owner=r.user, company_id=pk, brief=brief)
        else:
            item = one(rows.select_for_update(), pk=number(r.data, "id"))
            require(not item.cancelled and not item.delivered)
            if cmd == "accept":
                require(item.quoted and not item.accepted and r.data.get("consent") is True
                        and r.data.get("quote") == item.quote)
                item.accepted = now()
            else:
                require(cmd == "cancel" and not item.accepted)
                item.cancelled = now()
            item.save()
        audit(r.user, "production." + cmd, item.pk)
    return Response({"orders": list(rows.order_by("-pk").values(
        "id", "brief", "quote", "quoted", "accepted", "cancelled", "delivered", "video_id"
    ))})


class ProductionForm(forms.ModelForm):
    delivery = forms.UUIDField(required=False, help_text="Approved, unpublished job video owned by the operator. Ownership transfers to the requester for private review.")

    class Meta:
        model = ProductionRequest
        fields = ["quote"]

    def clean(self):
        data = super().clean()
        # Django admin wraps changeform POST in an atomic transaction.
        request = self.request
        order = self.instance
        if not (enabled() and request.user.is_staff and request.user.has_perm("jobs.change_productionrequest")
                and order.owner_id != request.user.pk and owners().select_for_update().filter(
                    user=order.owner_id, company=order.company_id).exists()):
            raise forms.ValidationError("Request unavailable")
        current = ProductionRequest.objects.select_for_update().get(pk=order.pk)
        if current.delivered or current.cancelled or current.quoted != order.quoted or current.accepted != order.accepted:
            raise forms.ValidationError("Request changed or closed. Reload.")
        if not current.quoted:
            if not data.get("quote") or data.get("delivery"):
                raise forms.ValidationError("Provide the complete quote only")
            order.quoted = now()
        elif current.accepted and data.get("delivery"):
            video = Asset.objects.select_for_update().filter(
                pk=data["delivery"], owner=request.user, kind="job", approved=True, state="ready"
            ).first()
            if not video or video.job_set.exists() or video.application_set.exists() or ProductionRequest.objects.filter(video=video).exists():
                raise forms.ValidationError("Video unavailable")
            order.video = video
            order.delivered = now()
        else:
            raise forms.ValidationError("Wait for acceptance, then supply the delivery video")
        return data


@admin.register(ProductionRequest)
class ProductionAdmin(admin.ModelAdmin):
    form = ProductionForm
    list_display = ["id", "company", "owner", "quoted", "accepted", "cancelled", "delivered"]
    fields = [*list_display, "brief", "quote", "video", "delivery"]

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def has_change_permission(self, request, obj=None):
        return enabled() and super().has_change_permission(request, obj)

    def get_readonly_fields(self, request, obj=None):
        return [*self.list_display, "brief", "video"] + (["quote"] if obj and obj.quoted else [])

    def get_form(self, request, obj=None, **kwargs):
        form = super().get_form(request, obj, **kwargs)
        return type("StaffForm", (form,), {"request": request})

    def save_model(self, request, obj, form, change):
        if obj.delivered:
            obj.video.owner = obj.owner
            obj.video.approved = False
            obj.video.save(update_fields=["owner", "approved"])
        super().save_model(request, obj, form, change)
        audit(request.user, "production.delivered" if obj.delivered else "production.quoted", obj.pk)
