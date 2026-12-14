"""Deliver consented interview reminders using the Expo Push Service."""

import json
import os
from datetime import timedelta
from urllib.request import Request, build_opener

from celery import shared_task
from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Exists, OuterRef, Q
from django.utils.timezone import now
from drf_spectacular.utils import extend_schema
from rest_framework import serializers as s
from rest_framework.decorators import api_view

from .auth import digest
from .hiring import interviews, private, reminder_enabled
from .models import Communication, Device, InterviewOptOut, Profile, PushEndpoint, PushDelivery
from .provider_login import NoRedirect
from .views import audit, one, require, valid


def enabled():
    return not settings.SANDBOX and bool(os.getenv("VJ_EXPO_PUSH_ACCESS", ""))


class Enrollment(s.Serializer):
    token = s.RegexField(r"\A(?:ExpoPushToken|ExponentPushToken)\[[A-Za-z0-9_-]{16,128}\]\Z")
    language = s.ChoiceField(choices=["de", "en"])
    consent = s.BooleanField()


@extend_schema(request=Enrollment, responses=dict)
@api_view(["GET", "POST", "DELETE"])
@transaction.atomic
def enrollment(r):
    profile = one(Profile.objects.select_for_update(), user=r.user, adult=True)
    require(isinstance(r.auth, Device))
    available = enabled() and profile.sandbox is None
    own = PushEndpoint.objects.filter(device=r.auth)
    if r.method == "POST":
        data = valid(Enrollment, r).validated_data
        require(available and data["consent"])
        # A token may move between VideoJob sessions on the same handset.
        try:
            with transaction.atomic():
                PushEndpoint.objects.filter(token=data["token"]).exclude(device=r.auth).delete()
                endpoint, _ = PushEndpoint.objects.update_or_create(
                    device=r.auth,
                    defaults={"token": data["token"], "language": data["language"], "invalid": False},
                )
        except IntegrityError:
            return private({"detail": "Device token changed. Retry enrollment."}, 409)
        audit(r.user, "push.enrolled", endpoint.pk)
    elif r.method == "DELETE":
        own.delete()
        audit(r.user, "push.revoked", profile.pk)
    return private({"available": available, "enabled": available and own.filter(invalid=False).exists(),
                    "invalid": own.filter(invalid=True).exists()})


def expo(action, payload):
    path = {"send": "send", "receipts": "getReceipts"}[action]
    request = Request(
        "https://exp.host/--/api/v2/push/" + path,
        data=json.dumps(payload).encode(),
        headers={"Accept": "application/json", "Content-Type": "application/json",
                 "Authorization": "Bearer " + os.environ["VJ_EXPO_PUSH_ACCESS"]},
    )
    with build_opener(NoRedirect()).open(request, timeout=5) as response:
        body = response.read(64 * 1024 + 1)
    if len(body) > 64 * 1024:
        raise ValueError("Push response exceeds limit")
    return json.loads(body)["data"]


def pending(current):
    meetings = Communication.objects.filter(
        kind="interview", accepted=True, cancelled=None, starts__gt=current,
        starts__lte=current + timedelta(minutes=15),
    ).filter(Q(application__candidate=OuterRef("device__user")) | Q(host=OuterRef("device__user")))
    return PushEndpoint.objects.filter(
        invalid=False, device__user__is_active=True, device__user__profile__adult=True,
        device__user__profile__sandbox=None,
    ).filter(Exists(meetings), ~Exists(InterviewOptOut.objects.filter(user=OuterRef("device__user"))))


def send(endpoint, meeting):
    # Postgres coordinates competing workers. A crash or uncertain provider
    # response leaves a claimed delivery so the same reminder is never resent.
    with transaction.atomic():
        fresh = PushEndpoint.objects.select_for_update().filter(pk=endpoint.pk, invalid=False).first()
        if not fresh or fresh.token != endpoint.token or not reminder_enabled(endpoint.device.user):
            return
        if not interviews(endpoint.device.user).filter(pk=meeting.pk, starts__gt=now()).exists():
            return
        row, claimed = PushDelivery.objects.get_or_create(
            endpoint=fresh, meeting=meeting, defaults={"token_digest": digest(fresh.token.encode())},
        )
        if not claimed:
            return
    try:
        ticket = expo("send", {
            "to": fresh.token, "title": "VideoJob", "channelId": "interviews",
            "body": "You have an upcoming interview." if fresh.language == "en" else "Du hast bald ein Vorstellungsgespräch.",
            "ttl": max(0, min(900, int((meeting.starts - now()).total_seconds()))),
        })
    except (OSError, ValueError, TypeError, KeyError):
        return
    if not isinstance(ticket, dict):
        return
    if ticket.get("status") == "ok" and isinstance(ticket.get("id"), str) and len(ticket["id"]) <= 64:
        PushDelivery.objects.filter(pk=row.pk).update(receipt=ticket["id"])
    else:
        if (ticket.get("details") or {}).get("error") == "DeviceNotRegistered":
            PushEndpoint.objects.filter(pk=fresh.pk, token=fresh.token).update(invalid=True)
        PushDelivery.objects.filter(pk=row.pk).update(resolved=True)


def receipts(current):
    rows = list(PushDelivery.objects.filter(
        created__lte=current - timedelta(minutes=15), created__gt=current - timedelta(days=1),
        resolved=False,
    ).exclude(receipt="").select_related("endpoint").order_by("pk")[:50])
    if not rows:
        return
    try:
        response = expo("receipts", {"ids": [row.receipt for row in rows]})
    except (OSError, ValueError, TypeError, KeyError):
        return
    if not isinstance(response, dict):
        return
    for row in rows:
        receipt = response.get(row.receipt)
        if not isinstance(receipt, dict):
            continue
        if ((receipt.get("details") or {}).get("error") == "DeviceNotRegistered"
                and digest(row.endpoint.token.encode()) == row.token_digest):
            PushEndpoint.objects.filter(pk=row.endpoint_id, token=row.endpoint.token).update(invalid=True)
        PushDelivery.objects.filter(pk=row.pk).update(resolved=True)


@shared_task(soft_time_limit=55, time_limit=60)
def dispatch_interview_push():
    if not enabled():
        return
    current = now()
    PushDelivery.objects.filter(created__lt=current - timedelta(days=30)).delete()
    receipts(current)
    for endpoint in pending(current).select_related("device__user").order_by("checked", "pk")[:15]:
        due = interviews(endpoint.device.user).filter(
            starts__gt=current, starts__lte=current + timedelta(minutes=15),
        ).exclude(pushdelivery__endpoint=endpoint)
        PushEndpoint.objects.filter(pk=endpoint.pk).update(checked=current)
        for meeting in due[:2]:
            send(endpoint, meeting)
