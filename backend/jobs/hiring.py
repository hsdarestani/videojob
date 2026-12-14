"""Interview scheduling plus private, version-bound agreement handoff."""

import hashlib
import hmac
import os
import re
import time
from datetime import timedelta
from urllib.parse import urlsplit

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils.timezone import now
from drf_spectacular.utils import extend_schema
from rest_framework import serializers as s
from rest_framework.decorators import (
    api_view,
    authentication_classes,
    permission_classes,
)
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .events import signal_update
from .models import (
    Agreement,
    Application,
    Communication,
    ContractTemplate,
    HireFeedback,
    InterviewOptOut,
    Membership,
    Profile,
    Reservation,
)
from .views import audit, one, permitted, record, require, valid

INACTIVE = ("rejected", "withdrawn", "closed", "hired")
OFFER = ("offer", "negotiation", "contract_received", "signed")
LEGACY_LENGTH = timedelta(minutes=30)


def interviews(user):
    profile = one(Profile, user=user, adult=True)
    visible = (
        permitted(user)
        .filter(
            anonymous=False,
            job__company__approved=True,
            job__company__sandbox=profile.sandbox,
            candidate__profile__adult=True,
            candidate__profile__sandbox=profile.sandbox,
            candidate__is_active=True,
        )
        .exclude(status__in=INACTIVE)
        .exclude(job__company__blocked_by__user=user)
    )
    meetings = Communication.objects.filter(
        kind="interview", application__in=visible, cancelled=None, accepted=True
    )
    if profile.role == "employer":
        meetings = meetings.filter(host=user)
    return meetings.order_by("starts", "pk")


def reminder_enabled(user):
    return not InterviewOptOut.objects.filter(user=user).exists()


class ReminderForm(s.Serializer):
    enabled = s.BooleanField()


@extend_schema(request=ReminderForm, responses=dict)
@api_view(["GET", "PATCH"])
@transaction.atomic
def reminders(r):
    # Derive notices from live bookings so withdrawal, cancellation and revoked
    # access cannot leave a stale private message queued for delivery.
    if r.method == "PATCH":
        one(Profile.objects.select_for_update(), user=r.user, adult=True)
        if valid(ReminderForm, r).validated_data["enabled"]:
            InterviewOptOut.objects.filter(user=r.user).delete()
        else:
            InterviewOptOut.objects.get_or_create(user=r.user)
        audit(r.user, "interview.preference", r.user.pk)
    from .reminder_delivery import simulate, dispatch, SimulatedPush
    from .models import ReminderDevice, ReminderDelivery
    sandbox = simulate(r.user.profile)
    if sandbox:
        dispatch(r.user, SimulatedPush())
    enabled = reminder_enabled(r.user)
    current = now()
    due = interviews(r.user).filter(
        starts__gt=current, starts__lte=current + timedelta(days=1)
    )
    return private(
        {
            "enabled": enabled,
            "push": {
                "enabled": ReminderDevice.objects.filter(user=r.user, invalid=False).exists(),
                "invalid": ReminderDevice.objects.filter(user=r.user, invalid=True).exists(),
                "receipts": ReminderDelivery.objects.filter(device__user=r.user, meeting__in=due).count() if enabled else 0,
            } if sandbox else None,
            "due": (
                list(
                    due.values(
                        "id",
                        "starts",
                        "ends",
                        "meeting",
                        "application_id",
                        "application__job__title",
                    )[:50]
                )
                if enabled
                else []
            ),
        }
    )


def participants(user, a, host_id):
    require(not a.anonymous and a.status not in INACTIVE + OFFER)
    # Lock profiles in canonical order across applications. A second booking
    # must observe the first commit in PostgreSQL, including shift reservations.
    members = list(
        Profile.objects.select_for_update(of=("self",))
        .filter(
            user_id__in=[a.candidate_id, host_id],
            adult=True,
            user__is_active=True,
            sandbox=a.job.company.sandbox,
        )
        .order_by("user_id")
    )
    require(len(members) == 2 and a.job.company.approved)
    require(not a.candidate.profile.blocked.filter(pk=a.job.company_id).exists())
    require(user.pk in [a.candidate_id, host_id])
    one(
        Membership.objects.select_for_update(),
        user_id=host_id,
        company_id=a.job.company_id,
    )
    from .offices import jobs_for
    require(jobs_for(host_id).filter(pk=a.job_id).exists())


def interview_overlap(candidate_id, start, end, host=None):
    # Old bookings may lack both an end and an assigned recruiter.
    involved = Q(application__candidate_id=candidate_id)
    if host:
        involved |= Q(host_id=host) | Q(
            host=None, application__job__company__membership__user_id=host
        )
    return (
        Communication.objects.filter(
            involved,
            kind="interview",
            cancelled=None,
            accepted=True,
            starts__lt=end,
        )
        .exclude(application__status__in=INACTIVE)
        .filter(Q(ends__gt=start) | Q(ends=None, starts__gt=start - LEGACY_LENGTH))
    )


def change_interview(r, a, q):
    accept = "accept" in r.data
    field = "accept" if accept else "cancel"
    event_id = s.IntegerField(min_value=1, max_value=2**63 - 1).run_validation(
        r.data[field]
    )
    entry = one(q, pk=event_id, kind="interview", cancelled=None, starts__gt=now())
    candidate = a.candidate_id == r.user.pk
    host = entry.host_id or (
        r.user.pk if entry.author_id == a.candidate_id else entry.author_id
    )
    if not accept:
        # Either participant can cancel, including after the other side loses
        # its grant. No active contract status is changed by a cancellation.
        require(candidate or r.user.pk == host)
        entry.cancelled = now()
        entry.save(update_fields=["cancelled"])
        audit(r.user, "interview.cancel", entry.pk)
        if (
            a.status == "interview_scheduled"
            and not q.filter(accepted=True, cancelled=None, starts__gt=now()).exists()
        ):
            a.status = "interview_requested"
            a.save(update_fields=["status"])
            record(a, r.user)
        else:
            signal_update(a)
        return entry
    require(not entry.accepted and (entry.author_id == a.candidate_id) != candidate)
    participants(r.user, a, host)
    start, end = entry.starts, entry.ends or entry.starts + LEGACY_LENGTH
    busy = interview_overlap(a.candidate_id, start, end, host)
    shifts = Reservation.objects.filter(
        candidate_id=a.candidate_id,
        confirmed=True,
        shift__starts__lt=end,
        shift__ends__gt=start,
    )
    if busy.exists() or shifts.exists():
        return None
    entry.accepted, entry.host_id, entry.ends = True, host, end
    entry.save(update_fields=["accepted", "host", "ends"])
    a.status = "interview_scheduled"
    a.save(update_fields=["status"])
    record(a, r.user)
    return entry


def private(data, status=200):
    response = Response(data, status=status)
    response["Cache-Control"] = "private, no-store"
    return response


def gate(country):
    # No provider, country or third-party processing is approved by default.
    key = os.getenv("VJ_SIGNATURE_CALLBACK_KEY", "")
    return (
        not settings.SANDBOX
        and len(key) >= 32
        and country in ("DE", "AT", "CH")
        and country in os.getenv("VJ_SIGNATURE_COUNTRIES", "").split(",")
    )


def signing_link(value):
    try:
        uri = urlsplit(value)
        hosts = {name.strip().lower() for name in os.getenv("VJ_SIGNATURE_HOSTS", "").split(",") if name.strip()}
        require(uri.scheme == "https" and uri.hostname in hosts and uri.port in (None, 443)
                and re.fullmatch(r"[a-zA-Z0-9.-]+(?::443)?", uri.netloc)
                and "\\" not in value and all(32 < ord(char) != 127 for char in value))
    except ValueError:
        raise ValidationError("Invalid signing URL")
    return value


def terms(template, a):
    fields = {
        "company": a.job.company.name,
        "position": a.job.title,
        "city": a.job.city,
    }
    return re.sub(r"\{(company|position|city)\}", lambda m: fields[m[1]], template)


class AgreementForm(s.Serializer):
    action = s.ChoiceField(
        choices=["draft", "deliver", "void", "acknowledge", "authorize", "link"]
    )
    terms = s.CharField(required=False, max_length=16000)
    reference = s.UUIDField(required=False)
    digest = s.RegexField(r"\A[0-9a-f]{64}\Z", required=False)
    envelope = s.RegexField(r"\A[A-Za-z0-9_-]{1,128}\Z", required=False)
    signing_url = s.URLField(max_length=800, required=False, allow_blank=True)
    consent = s.BooleanField(default=False)


def agreement_payload(doc):
    return {
        name: getattr(doc, name)
        for name in (
            "reference",
            "terms",
            "digest",
            "delivered",
            "acknowledged",
            "consented",
            "envelope",
            "signed",
            "evidence_digest",
            "created",
            "voided",
        )
    }


def hiring_export(user):
    records = Agreement.objects.filter(
        application__candidate=user, delivered__isnull=False
    )
    return {
        "agreements": [agreement_payload(doc) for doc in records],
        "feedback": list(
            HireFeedback.objects.filter(application__candidate=user).values(
                "application_id", "created", "score", "comment"
            )
        ),
        "interview_reminders": reminder_enabled(user),
    }


def context(user, pk):
    profile = one(Profile, user=user, adult=True)
    a = one(
        permitted(user).select_for_update(of=("self",)),
        pk=pk,
        candidate__profile__adult=True,
        candidate__is_active=True,
        candidate__profile__sandbox=profile.sandbox,
        job__company__approved=True,
        job__company__sandbox=profile.sandbox,
        anonymous=False,
        status__in=OFFER + ("hired",),
    )
    candidate = user.pk == a.candidate_id
    require(not a.candidate.profile.blocked.filter(pk=a.job.company_id).exists())
    if not candidate:
        one(
            Membership.objects.select_for_update(),
            user=user,
            company_id=a.job.company_id,
            owner=True,
        )
    return a, candidate


@extend_schema(responses=dict)
@api_view(["GET"])
@transaction.atomic
def agreement_copy(r, pk):
    """Version-bound downloadable terms and evidence, never a signature substitute."""
    a, candidate = context(r.user, pk)
    doc = one(a.agreement_set, voided=None)
    require(not candidate or doc.delivered is not None)
    require(hashlib.sha256(doc.terms.encode()).hexdigest() == doc.digest)
    audit(r.user, "agreement.copy", doc.reference)
    from django.http import HttpResponse
    from django.core.serializers.json import DjangoJSONEncoder
    import json
    payload = agreement_payload(doc)
    response = HttpResponse(json.dumps(payload, cls=DjangoJSONEncoder, ensure_ascii=False, indent=2),
                            content_type="application/json; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="agreement-{doc.reference}.json"'
    response["Cache-Control"] = "private, no-store"
    return response


@extend_schema(responses={(200, "application/pdf"): bytes})
@api_view(["GET"])
@transaction.atomic
def agreement_pdf(r, pk, reference):
    a, candidate = context(r.user, pk)
    doc = one(a.agreement_set, reference=reference, voided=None)
    require(not candidate or doc.delivered is not None)
    require(hashlib.sha256(doc.terms.encode()).hexdigest() == doc.digest)
    from django.http import HttpResponse
    from .agreement_pdf import render

    response = HttpResponse(render(doc), content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="agreement-{doc.reference}.pdf"'
    response["Cache-Control"] = "private, no-store"
    audit(r.user, "agreement.copy", doc.reference)
    return response


@extend_schema(request=AgreementForm, responses=dict)
@api_view(["GET", "POST"])
@transaction.atomic
def hiring(r, pk):
    a, candidate = context(r.user, pk)
    enabled = gate(a.job.country) and not a.job.company.sandbox
    doc = a.agreement_set.filter(voided=None).order_by("-pk").first()
    if r.method == "POST":
        d = valid(AgreementForm, r).validated_data
        action = d["action"]
        require(a.status not in ("hired", "signed") and r.data.get("consent") is True)
        if action == "draft":
            require(not candidate and not doc and a.status in ("offer", "negotiation"))
            if not d.get("terms"):
                raise ValidationError("Enter the terms to preview.")
            body = terms(d["terms"], a)
            if len(body) > 16000:
                raise ValidationError("Expanded terms exceed 16000 characters.")
            doc = Agreement.objects.create(
                application=a,
                author=r.user,
                terms=body,
                digest=hashlib.sha256(body.encode()).hexdigest(),
            )
        else:
            require(
                doc
                and not doc.signed
                and doc.reference == d.get("reference")
                and doc.digest == d.get("digest")
            )
            if action == "deliver":
                require(not candidate and not doc.delivered)
                doc.delivered = now()
                a.status = "contract_received"
            elif action == "void":
                require(not candidate and not doc.envelope)
                doc.voided = now()
                if doc.delivered:
                    a.status = "negotiation"
            elif action == "acknowledge":
                require(candidate and doc.delivered and not doc.acknowledged)
                doc.acknowledged = now()
            elif action == "authorize":
                require(
                    enabled and candidate and doc.acknowledged and not doc.consented
                )
                doc.consented = now()
            elif action == "link":
                # A company owner provides a reference from the approved external
                # signing service. Only a verified callback can mark the record signed.
                require(
                    enabled
                    and not candidate
                    and doc.consented
                    and not doc.envelope
                    and d.get("envelope")
                )
                doc.envelope = d["envelope"]
                if d.get("signing_url"):
                    doc.signing_url = signing_link(d["signing_url"])
            try:
                with transaction.atomic():
                    doc.save()
            except IntegrityError:
                return private({"detail": "Envelope unavailable"}, 409)
            if action == "deliver" or (action == "void" and doc.delivered):
                a.save(update_fields=["status"])
                record(a, r.user)
            elif doc.delivered:
                signal_update(a)
        audit(r.user, "agreement." + action, doc.reference)
    visible = doc and not doc.voided and (not candidate or doc.delivered)
    if visible and r.method == "GET":
        audit(r.user, "agreement.view", doc.reference)
    payload = agreement_payload(doc) if visible else None
    if payload is not None and enabled and candidate and doc.consented and not doc.signed and doc.signing_url:
        try:
            payload["signing_url"] = signing_link(doc.signing_url)
        except (ValidationError, PermissionDenied):
            pass
    return private(
        {
            "agreement": payload,
            "external": enabled,
            "status": a.status,
            "feedback": candidate
            and HireFeedback.objects.filter(application=a).exists(),
        }
    )


class ContractTemplateForm(s.Serializer):
    title = s.CharField(max_length=100)
    body = s.CharField(max_length=16000)


@extend_schema(request=ContractTemplateForm, responses=dict)
@api_view(["GET", "POST", "DELETE"])
@transaction.atomic
def templates(r, pk):
    app, candidate = context(r.user, pk)
    require(not candidate and app.status in ("offer", "negotiation"))
    rows = ContractTemplate.objects.filter(company_id=app.job.company_id, country=app.job.country)
    if r.method == "POST":
        data = valid(ContractTemplateForm, r).validated_data
        if not rows.filter(title=data["title"]).exists() and rows.count() >= 30:
            raise ValidationError("Template limit reached")
        obj, _ = rows.update_or_create(title=data["title"], defaults={"body": data["body"]})
        audit(r.user, "agreement.template_save", obj.pk)
    elif r.method == "DELETE":
        template_id = s.IntegerField(min_value=1, max_value=2**63-1).run_validation(r.query_params.get("id"))
        row = one(rows, pk=template_id)
        audit(r.user, "agreement.template_delete", row.pk)
        row.delete()
    return private({"country": app.job.country, "templates": list(rows.order_by("title").values("id", "title", "body")[:30])})


class SignatureResult(s.Serializer):
    reference = s.UUIDField()
    envelope = s.RegexField(r"\A[A-Za-z0-9_-]{1,128}\Z")
    digest = s.RegexField(r"\A[0-9a-f]{64}\Z")
    evidence_digest = s.RegexField(r"\A[0-9a-f]{64}\Z")
    result = s.ChoiceField(choices=["signed"])


@extend_schema(request=SignatureResult, responses={204: None})
@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
@transaction.atomic
def signed(r):
    """Authenticated external completion receipt. Never use a browser redirect as proof."""
    key = os.getenv("VJ_SIGNATURE_CALLBACK_KEY", "")
    sent = r.headers.get("X-VideoJob-Time", "")
    require(
        not settings.SANDBOX
        and len(key) >= 32
        and re.fullmatch(r"[0-9]{10}", sent)
        and abs(time.time() - int(sent)) <= 300
    )
    body = r.body
    require(len(body) <= 4096 and r.content_type == "application/json")
    expected = hmac.new(key.encode(), sent.encode() + b"." + body, "sha256").hexdigest()
    proof = r.headers.get("X-VideoJob-Signature", "")
    require(
        re.fullmatch(r"[a-f0-9]{64}", proof) and hmac.compare_digest(expected, proof)
    )
    d = valid(SignatureResult, r).validated_data
    lookup = dict(
        reference=d["reference"],
        digest=d["digest"],
        envelope=d["envelope"],
        delivered__isnull=False,
        consented__isnull=False,
        voided=None,
    )
    pk = one(Agreement, **lookup).application_id
    a = one(
        Application.objects.select_for_update(of=("self",)),
        pk=pk,
        anonymous=False,
        job__company__approved=True,
        job__company__sandbox=None,
        candidate__profile__sandbox=None,
        candidate__profile__adult=True,
        candidate__is_active=True,
    )
    require(
        gate(a.job.country)
        and not a.candidate.profile.blocked.filter(pk=a.job.company_id).exists()
    )
    doc = one(Agreement.objects.select_for_update(), application=a, **lookup)
    if doc.signed:
        require(doc.evidence_digest == d["evidence_digest"])
        return Response(status=204)
    require(
        a.status == "contract_received"
        and hashlib.sha256(doc.terms.encode()).hexdigest() == doc.digest
    )
    doc.signed, doc.evidence_digest = now(), d["evidence_digest"]
    doc.save(update_fields=["signed", "evidence_digest"])
    audit(None, "agreement.receipt", doc.reference)
    a.status = "signed"
    a.save(update_fields=["status"])
    record(a, None)
    return Response(status=204)


class FeedbackForm(s.Serializer):
    score = s.IntegerField(min_value=1, max_value=5)
    comment = s.CharField(max_length=1000, required=False, allow_blank=True)
    availability = s.ChoiceField(choices=["active", "open", "unavailable"])


@extend_schema(request=FeedbackForm, responses={204: None})
@api_view(["POST"])
@transaction.atomic
def feedback(r, pk):
    a, candidate = context(r.user, pk)
    require(candidate and a.status == "hired" and r.data.get("consent") is True)
    d = valid(FeedbackForm, r).validated_data
    if HireFeedback.objects.filter(application=a).exists():
        return private({"detail": "Already submitted"}, 409)
    profile = Profile.objects.select_for_update().get(user=r.user)
    profile.availability = d.pop("availability")
    profile.save(update_fields=["availability"])
    HireFeedback.objects.create(application=a, **d)
    audit(r.user, "hire.feedback", pk)
    return Response(status=204)
