"""Private production requests. Never charge or auto-publish."""
from django import forms
from os import environ
from uuid import uuid4

from django.conf import settings
from django.contrib import admin
from django.db import transaction
from django.utils.html import format_html
from django.utils.timezone import now
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import api_view
from rest_framework.exceptions import APIException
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
    upload = forms.FileField(required=False, help_text="Upload a delivery video for scanning before transfer.")
    publish_delivery = forms.BooleanField(required=False, label="Deliver the inspected working video")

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
        upload = data.get("upload")
        delivery = data.get("delivery")
        working = data.get("publish_delivery")
        if sum(bool(value) for value in (upload, delivery, working)) > 1:
            raise forms.ValidationError("Choose one delivery action")
        if not current.quoted:
            if not data.get("quote") or upload or delivery or working:
                raise forms.ValidationError("Provide the complete quote only")
            order.quoted = now()
        elif current.accepted and upload:
            from .media import MIB, inspect_upload_request

            try:
                inspect_upload_request(request, 101 * MIB)
            except APIException:
                raise forms.ValidationError("Upload inspection unavailable or invalid length")
            if not 0 < upload.size <= 100 * MIB:
                raise forms.ValidationError("Video must be at most 100 MiB")
            if current.working_video_id:
                previous = Asset.objects.select_for_update().get(pk=current.working_video_id)
                if previous.owner_id != request.user.pk or previous.state in ("queued", "processing"):
                    raise forms.ValidationError("Wait for the current video to finish processing")
            order.working_video_id = current.working_video_id
        elif current.accepted and (delivery or working):
            videos = Asset.objects.select_for_update().filter(owner=request.user, kind="job", state="ready")
            video = (videos.filter(pk=current.working_video_id).first() if working else
                     videos.filter(pk=delivery, approved=True).first())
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
    fields = [*list_display, "brief", "quote", "video", "working_clip", "upload", "publish_delivery", "delivery"]

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def has_change_permission(self, request, obj=None):
        return enabled() and super().has_change_permission(request, obj)

    def get_readonly_fields(self, request, obj=None):
        return [*self.list_display, "brief", "video", "working_clip"] + (["quote"] if obj and obj.quoted else [])

    @admin.display(description="Working video")
    def working_clip(self, obj):
        if not obj.working_video_id:
            return "—"
        clip = obj.working_video
        if clip.state != "ready":
            return clip.state
        return format_html(
            '{} · <a href="/production-delivery/{}" target="_blank" rel="noopener">Preview video</a>',
            clip.state, obj.pk,
        )

    def get_form(self, request, obj=None, **kwargs):
        form = super().get_form(request, obj, **kwargs)
        return type("StaffForm", (form,), {"request": request})

    def save_model(self, request, obj, form, change):
        from .media import enqueue, erase

        upload = form.cleaned_data.get("upload")
        old = None
        if upload:
            old = obj.working_video
            upload.name = uuid4().hex
            clip = Asset.objects.create(file=upload, owner=request.user, kind="job")
            obj.working_video = clip
            transaction.on_commit(lambda: enqueue(clip.pk))
        if obj.delivered:
            if obj.working_video_id == obj.video_id:
                obj.working_video = None
            obj.video.owner = obj.owner
            obj.video.approved = False
            obj.video.save(update_fields=["owner", "approved"])
        super().save_model(request, obj, form, change)
        if old and not old.job_set.exists() and not old.application_set.exists() and not ProductionRequest.objects.filter(video=old).exists():
            erase(old)
            old.delete()
        action = "production.delivered" if obj.delivered else "production.uploaded" if upload else "production.quoted"
        audit(request.user, action, obj.pk)


@extend_schema(responses=bytes)
@api_view(["GET"])
def working_media(r, pk, name):
    from .media import RENDITION, rendition
    import re

    require(enabled() and r.user.is_staff and r.user.has_perm("jobs.change_productionrequest")
            and re.fullmatch(RENDITION, name))
    order = one(ProductionRequest.objects.select_related("working_video"), pk=pk, delivered=None,
                cancelled=None, accepted__isnull=False, working_video__owner=r.user, working_video__state="ready")
    if name == "index.m3u8":
        audit(r.user, "production.preview", order.pk)
    return rendition(order.working_video, name)
