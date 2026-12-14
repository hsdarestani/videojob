"""A company-managed pull connection for explicitly shared application records."""

import re
from secrets import token_urlsafe

from django.conf import settings
from django.db import transaction
from django.db.models import Exists, OuterRef
from django.urls import reverse
from django.utils.crypto import salted_hmac
from drf_spectacular.utils import extend_schema
from rest_framework import serializers as s
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny

from .auth import digest
from .hiring import private
from .models import Application, AtsAccess, AtsRelease, Membership, Profile
from .views import audit, one, require, role, valid


def available_access():
    return AtsAccess.objects.filter(company__approved=True, company__sandbox=None).filter(
        Exists(Membership.objects.filter(
            company_id=OuterRef("company_id"), user_id=OuterRef("issuer_id"), owner=True,
            user__is_active=True, user__profile__adult=True, user__profile__sandbox=None,
        ))
    )


class Connection(s.Serializer):
    destination = s.CharField(max_length=100)
    consent = s.BooleanField()


@extend_schema(request=Connection, responses=dict)
@api_view(["GET", "POST", "DELETE"])
@transaction.atomic
def manage(r, pk):
    profile = role(r.user, "employer")
    require(not settings.SANDBOX and profile.adult and profile.sandbox is None)
    membership = one(
        Membership.objects.select_related("company").select_for_update(of=("company",)), user=r.user, owner=True,
        company_id=pk, company__approved=True, company__sandbox=None,
    )
    existing = AtsAccess.objects.select_for_update().filter(company_id=pk).first()
    if r.method == "POST":
        data = valid(Connection, r).validated_data
        require(data["consent"])
        if existing and existing.destination != data["destination"]:
            raise s.ValidationError("Disconnect the previous destination first so candidates can consent again.")
        token = token_urlsafe(32)
        AtsAccess.objects.update_or_create(company=membership.company, defaults={
            "issuer": r.user, "destination": data["destination"], "digest": digest(token.encode("ascii")),
        })
        audit(r.user, "ats.connection", pk)
        return private({"destination": data["destination"], "token": token,
                        "endpoint": r.build_absolute_uri(reverse("ats_feed"))}, 201)
    if r.method == "DELETE":
        if existing:
            existing.delete()
            audit(r.user, "ats.disconnect", pk)
        return private({"destination": None})
    return private({"destination": existing.destination if existing else None})


class AtsSharingConsent(s.Serializer):
    consent = s.BooleanField()
    destination = s.CharField(required=False, max_length=100)
    connection = s.UUIDField(required=False)


def shareable(app, *, blocked=None):
    if blocked is None:
        blocked = app.candidate.profile.blocked.filter(pk=app.job.company_id).exists()
    return (not app.anonymous and app.status not in ("withdrawn", "closed", "rejected")
            and app.candidate.is_active and app.candidate.profile.adult
            and app.candidate.profile.sandbox is None
            and app.job.company.approved and app.job.company.sandbox is None
            and not blocked)


@extend_schema(request=AtsSharingConsent, responses=dict)
@api_view(["GET", "POST"])
@transaction.atomic
def consent(r, pk):
    profile = one(Profile.objects.select_for_update(), user=r.user, role="candidate", adult=True)
    require(not settings.SANDBOX and profile.sandbox is None)
    app = one(Application.objects.select_for_update(), pk=pk, candidate=r.user)
    access = available_access().filter(company_id=app.job.company_id).first()
    data = valid(AtsSharingConsent, r).validated_data if r.method == "POST" else None
    if data and not data["consent"]:
        # Revocations also cover a disconnected or newly inaccessible application.
        AtsRelease.objects.filter(application=app).update(consented=False)
        audit(r.user, "ats.share_revoked", pk)
    if not access or not shareable(app):
        require(not data or not data["consent"])
        return private({"destination": None, "shared": False})
    if data and data["consent"]:
        require(data.get("destination") == access.destination and data.get("connection") == access.reference)
        AtsRelease.objects.update_or_create(access=access, application=app, defaults={"consented": True})
        audit(r.user, "ats.share_allowed", pk)
    return private({"destination": access.destination, "connection": access.reference,
                    "shared": AtsRelease.objects.filter(access=access, application=app, consented=True).exists()})


@extend_schema(responses=dict)
@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def feed(r):
    authorization = r.headers.get("Authorization", "")
    match = re.fullmatch(r"Bearer ([A-Za-z0-9_-]{43})", authorization)
    require(not settings.SANDBOX and match)
    access = one(available_access(), digest=digest(match[1].encode("ascii")))
    after = s.IntegerField(min_value=0, max_value=2**63-1).run_validation(r.query_params.get("after", 0))
    blocks = Profile.objects.filter(blocked__pk=access.company_id, user_id=OuterRef("application__candidate_id"))
    releases = list(AtsRelease.objects.filter(access=access, pk__gt=after).annotate(blocked=Exists(blocks)).select_related(
        "application__candidate__profile", "application__job__company",
    ).order_by("pk")[:101])
    rows = []
    for row in releases[:100]:
        app = row.application
        payload = {"reference": row.reference, "action": "delete"}
        if row.consented and app and app.job.company_id == access.company_id and shareable(app, blocked=row.blocked):
            payload.update(
                action="upsert", vacancy=app.job_id, position=app.job.title, status=app.status,
                candidate=salted_hmac("ats.pull.v1", f"{access.company_id}:{app.candidate_id}", algorithm="sha256").hexdigest(),
                email=app.candidate.email, profession=app.snapshot.get("profession", ""),
            )
        rows.append(payload)
    return private({"records": rows, "next": releases[99].pk if len(releases) > 100 else None})
