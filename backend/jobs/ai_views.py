"""Private, one-shot, advisory drafts. Review grants no right to publish or apply."""

from datetime import datetime, time, timedelta, timezone

from django.conf import settings
from django.db import transaction
from django.utils.timezone import now
from drf_spectacular.utils import extend_schema
from rest_framework import serializers as s
from rest_framework.decorators import api_view
from rest_framework.exceptions import Throttled, ValidationError
from rest_framework.response import Response

from . import ai_gateway as gateway
from .ai_models import AIAllowance, AIAttempt, AIBudget
from .discovery import available
from .models import Company, Job, Profile
from .views import audit, one, require, valid


class AIRequest(s.Serializer):
    purpose = s.ChoiceField(choices=list(gateway.TASKS))
    locale = s.ChoiceField(choices=["de", "en"])
    consent = s.BooleanField()
    policy = s.CharField(max_length=40)
    excerpt = s.CharField(max_length=2500, required=False, allow_blank=True)
    job = s.IntegerField(min_value=1, max_value=2**63 - 1, required=False)
    company = s.IntegerField(min_value=1, max_value=2**63 - 1, required=False)


class AIPreference(s.Serializer):
    applications_per_day = s.IntegerField(min_value=0, max_value=1000)


class AIReview(s.Serializer):
    decision = s.ChoiceField(choices=["approved", "edited", "discarded"])


def personal_cap(user, config):
    allowance = AIAllowance.objects.filter(actor=user).first()
    if allowance:
        return min(config.applications, allowance.applications_per_day)
    return config.applications


def today(user, day):
    start = datetime.combine(day, time.min, tzinfo=timezone.utc)
    return AIAttempt.objects.filter(
        actor=user, created__gte=start, created__lt=start + timedelta(days=1)
    )


def variants_left(user):
    from os import environ
    from .billing_models import premium
    from .billing_gateway import enabled
    raw = environ.get("VJ_TEST_PREMIUM_VARIANTS", "")
    if not enabled() or not raw:
        return None
    if not raw.isdecimal() or len(raw) > 6 or not premium(candidate__user=user):
        return 0
    used = today(user, now().date()).filter(purpose="variant").exclude(
        state__in=["invalid", "unavailable"]
    ).count()
    return max(0, int(raw) - used)


def eligible(user):
    profile = Profile.objects.filter(user=user, adult=True, sandbox=None).first()
    if not profile or settings.SANDBOX:
        return {}
    tasks = dict(gateway.CANDIDATE if profile.role == "candidate" else gateway.EMPLOYER)
    if user.is_staff and user.has_perm("jobs.change_job"):
        tasks.update(gateway.STAFF)
    return tasks


@extend_schema(request=AIPreference, responses=dict)
@api_view(["GET", "PATCH"])
def options(request):
    config = gateway.policy()
    user = request.user
    tasks = eligible(user) if config else {}
    if not tasks:
        if request.method == "PATCH":
            require(False)
        return Response({"enabled": False})
    if request.method == "PATCH":
        limit = valid(AIPreference, request).validated_data["applications_per_day"]
        require("application" in tasks and limit <= config.applications)
        AIAllowance.objects.update_or_create(
            actor=user, defaults={"applications_per_day": limit}
        )
        audit(user, "ai.preference", user.pk)
    return Response(
        {
            "enabled": True,
            "policy": config.revision,
            "providers": [item.vendor for item in config.endpoints],
            "purposes": list(tasks),
            "premium_variants_left": variants_left(user),
            "attempts": today(user, now().date()).count(),
            "limit": config.attempts,
            "applications_per_day": personal_cap(user, config),
            "max_applications": config.applications,
        }
    )


@extend_schema(responses=dict)
@api_view(["GET"])
def usage(request):
    cursor = (
        s.DateTimeField().run_validation(request.query_params["before"])
        if "before" in request.query_params
        else now()
    )
    return Response(
        {
            "attempts": list(
                AIAttempt.objects.filter(actor=request.user, created__lt=cursor)
                .order_by("-created")
                .values(
                    "id",
                    "created",
                    "purpose",
                    "model",
                    "vendor",
                    "policy",
                    "input_tokens",
                    "output_tokens",
                    "state",
                    "reviewed_at",
                )[:100]
            )
        }
    )


def input_for(user, data):
    purpose = data["purpose"]
    require(purpose in eligible(user))
    excerpt = data.get("excerpt", "")
    job = None
    if purpose in gateway.STAFF:
        job = one(Job, pk=data.get("job"), company__sandbox=None)
        excerpt = job.description[:2500]
    elif purpose in gateway.EMPLOYER:
        one(
            Company,
            pk=data.get("company"),
            approved=True,
            membership__user=user,
            sandbox=None,
        )
    elif purpose in gateway.TARGET:
        jobs = available(user.profile).exclude(application__candidate=user)
        job = one(jobs, pk=data.get("job"))
    source = {"excerpt": excerpt}
    if job is not None:
        source.update(title=job.title, employment=job.employment, industry=job.industry)
    # No account data, candidate records, IDs, hidden CV fields or attachments.
    if not excerpt or any(gateway.CONTACT.search(value) for value in source.values()):
        raise ValidationError("redact")
    return job, source


@transaction.atomic
def reserve(user, config, purpose, endpoint, job):
    # One row locked across all actors. Release the lock before network I/O.
    day = now().date()
    budget, _ = AIBudget.objects.select_for_update().get_or_create(day=day)
    attempts = today(user, day)
    if (
        budget.reserved_micros + endpoint.reservation > config.budget
        or attempts.count() >= config.attempts
    ):
        raise Throttled()
    if purpose == "variant" and variants_left(user) == 0:
        raise Throttled()
    if purpose == "application":
        proposals = attempts.filter(purpose=purpose).exclude(
            state__in=["invalid", "unavailable"]
        )
        if proposals.count() >= personal_cap(user, config):
            raise Throttled()
    budget.reserved_micros += endpoint.reservation
    budget.save(update_fields=["reserved_micros"])
    entry = AIAttempt.objects.create(
        purpose=purpose,
        actor=user,
        policy=config.revision,
        vendor=endpoint.vendor,
        model=endpoint.model,
        reserved_micros=endpoint.reservation,
        job=job,
    )
    audit(user, "ai.consent", entry.pk)
    return entry


def finish(attempt, state):
    attempt.state = state
    attempt.save(update_fields=["state", "input_tokens", "output_tokens"])


@extend_schema(request=AIRequest, responses=dict)
@api_view(["POST"])
def draft(request):
    config = gateway.policy()
    require(config is not None)
    data = valid(AIRequest, request).validated_data
    require(request.data.get("consent") is True and data["policy"] == config.revision)
    purpose = data["purpose"]
    for endpoint in config.endpoints:
        job, source = input_for(request.user, data)
        attempt = reserve(request.user, config, purpose, endpoint, job)
        try:
            completion = gateway.generate(endpoint, purpose, data["locale"], source)
            attempt.input_tokens, attempt.output_tokens = (
                completion.input_tokens,
                completion.output_tokens,
            )
            result = gateway.validate(completion.content, purpose, source)
        except gateway.Unavailable:
            # Even uncertain failures consume budget. Fallback only for a transient outage.
            finish(attempt, "unavailable")
            continue
        except gateway.Invalid:
            finish(attempt, "invalid")
            break
        finish(attempt, "pending")
        return Response(
            {"id": attempt.pk, "requires_review": True, **result},
            headers={"Cache-Control": "private, no-store"},
        )
    return Response({"detail": "unavailable"}, status=503)


@extend_schema(request=AIReview, responses={204: None})
@api_view(["POST"])
@transaction.atomic
def review(request, pk):
    decision = valid(AIReview, request).validated_data["decision"]
    entry = one(
        AIAttempt.objects.select_for_update(),
        pk=pk,
        actor=request.user,
        state="pending",
    )
    require(entry.purpose in eligible(request.user))
    if decision != "discarded" and entry.purpose in gateway.TARGET:
        one(
            available(request.user.profile).exclude(
                application__candidate=request.user
            ),
            pk=entry.job_id,
        )
    entry.state = decision
    entry.reviewed_at = now()
    entry.save(update_fields=["state", "reviewed_at"])
    audit(request.user, "ai." + decision, pk)
    # Intentionally never updates a profile, vacancy, or application.
    return Response(status=204)
