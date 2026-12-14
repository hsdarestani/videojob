"""Purpose-specific read models. Never join personal fields into aggregate outputs."""

from datetime import timedelta, timezone
from hashlib import sha256
import re
from secrets import token_urlsafe

from django.conf import settings
from django.db import transaction
from django.db.models import Count, Q, Prefetch
from django.http import Http404, HttpResponse
from django.urls import reverse
from django.utils.timezone import now
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError
from drf_spectacular.utils import extend_schema
from .models import Job, Company, Signal, Event, Asset, Review, Choice, Profile, CalendarSubscription
from .views import role, permitted, one, require, audit
from .discovery import available
from .serializers import Organization, Vacancy


@extend_schema(operation_id="company_page", responses=dict)
@api_view(["GET"])
def company(r, pk):
    p = r.user.profile
    c = one(
        Company.objects.exclude(blocked_by=p), approved=True, sandbox=p.sandbox, pk=pk
    )
    jobs = (
        available(p)
        .filter(company=c)
        .prefetch_related(Prefetch("videos", queryset=Asset.objects.select_related("owner__profile").filter(
            kind="job", approved=True, state="ready"
        )))
        .select_related("company")
    )
    return Response(
        {
            **Organization(c).data,
            "followers": c.followers.filter(
                sandbox=c.sandbox, role="candidate", user__is_active=True
            ).exclude(blocked=c).count(),
            "jobs": Vacancy(jobs.order_by("-publish", "-pk")[:50], many=True).data,
            "reviews": list(Review.objects.filter(
                published=True, application__anonymous=False,
                application__job__company=c, application__candidate__is_active=True,
            ).exclude(application__candidate__profile__blocked=c).filter(
                Q(kind="employee", application__status="hired")
                | Q(kind="process", application__status__in=["hired", "closed", "rejected"])
            ).order_by("-pk").values("id", "kind", "score", "body")[:50]),
        }
    )


@extend_schema(responses=dict)
@api_view(["GET"])
def analytics(r, pk):
    p = role(r.user, "employer")
    c = one(Company, membership__user=r.user, approved=True, pk=pk, sandbox=p.sandbox)
    from .offices import jobs_for
    rows = jobs_for(r.user, Job.objects.filter(company=c)).annotate(
        unique_views=Count("signal", filter=Q(signal__kind="view"), distinct=True),
        video_viewers=Count("signal", filter=Q(signal__kind="play"), distinct=True),
        applications=Count("application", distinct=True),
    )
    return Response(list(rows.values("id", "title", "unique_views", "video_viewers", "applications")))


@extend_schema(responses=dict)
@api_view(["GET"])
def salaries(r):
    p = role(r.user, "candidate")
    needed = ["currency", "period", "employment", "title"]
    if not all(r.query_params.get(k) for k in needed):
        raise ValidationError("Select currency, period, employment and title")
    q = available(p).filter(
        salary__isnull=False, **{k + "__iexact": r.query_params[k] for k in needed}
    )
    # Compare public offers only. Suppress the cross-company comparison
    # when only one employer is represented. No employee salaries are used.
    if r.query_params.get("compare") == "1":
        from .hiring import private
        offers = list(q.order_by("-salary", "pk").values(
            "company_id", "company__name", "city", "country", "salary", "currency", "period"
        )[:100])
        if len({offer["company_id"] for offer in offers}) < 2:
            return private([])
        for offer in offers:
            del offer["company_id"]
        return private(offers)
    return Response(
        list(
            q.order_by("-salary", "pk").values(
                "company__name", "city", "country", "salary", "currency", "period"
            )[:100]
        )
    )


@extend_schema(request=dict, responses=dict)
@api_view(["GET","POST"])
def notifications(r):
    p = role(r.user, "candidate")
    q = Event.objects.filter(application__candidate=r.user).order_by("-created", "-pk")
    from .models import EventRead
    from rest_framework import serializers
    from .hiring import private
    if r.method == "POST":
        key = serializers.IntegerField(min_value=1, max_value=2**63-1).run_validation(r.data.get("read"))
        event = one(q, pk=key)
        EventRead.objects.get_or_create(event=event)
        return private({"read": key})
    events = list(q.values("id", "application_id", "application__job__title", "status", "created", "eventread__created")[:100])
    for event in events:
        event["unread"] = event.pop("eventread__created") is None
    if r.query_params.get("include_visits") != "1":
        return private(events)
    from .accounts import current
    from .community import visible
    from .models import ProfileVisit
    visits = []
    if p.adult and current(p, "visits"):
        visits = list(ProfileVisit.objects.filter(candidate=p, company__in=visible(p))
                      .order_by("-day", "-pk").values("id", "company__name", "day")[:20])
    return private({"events": events, "visits": visits})


@extend_schema(request=dict, responses={204: None})
@api_view(["POST"])
@transaction.atomic
def reset(r):
    from .accounts import current

    p = one(Profile.objects.select_for_update(), pk=role(r.user, "candidate").pk)
    require(r.data.get("consent") is True)
    Signal.objects.filter(profile=p, kind__in=["skip", "view", "like", "play", "watch", "watch_long", "disinterest"]).delete()
    if current(p, "learning"):
        # Retain saved jobs and applications while resetting the learning window.
        Choice.objects.create(profile=p, purpose="learning", enabled=True, version=p.consent_version)
    audit(r.user, "recommendations.reset", p.pk)
    return Response(status=204)


@extend_schema(responses=dict)
@api_view(["GET"])
def calendar(r):
    from .hiring import interviews, private, reminder_enabled

    q = interviews(r.user)
    if r.query_params.get("download") != "ics":
        return private(
            list(
                q.values("id", "application_id", "starts", "ends", "meeting", "text", "application__job__title")[
                    :250
                ]
            )
        )
    event_id = r.query_params.get("interview")
    if event_id is not None:
        if not event_id.isascii() or not event_id.isdecimal() or not 1 <= len(event_id) <= 18:
            raise ValidationError({"interview": "Invalid interview ID."})
        events = [one(q, pk=int(event_id))]
    else:
        events = q[:250]
    return calendar_file(events, alarm=reminder_enabled(r.user), download=True)


@extend_schema(request=dict, responses=dict)
@api_view(["GET", "POST", "DELETE"])
@transaction.atomic
def calendar_subscription(r):
    from .hiring import private

    profile = one(Profile.objects.select_for_update(), user=r.user, adult=True)
    available = not settings.SANDBOX and profile.sandbox is None
    subscriptions = CalendarSubscription.objects.filter(profile=profile)
    if r.method == "GET":
        return private({"available": available, "enabled": available and subscriptions.exists()})
    if r.method == "DELETE":
        subscriptions.delete()
        return private({"available": available, "enabled": False})
    require(available and r.data.get("consent") is True)
    token = token_urlsafe(32)
    CalendarSubscription.objects.update_or_create(
        profile=profile, defaults={"digest": sha256(token.encode("ascii")).hexdigest()},
    )
    audit(r.user, "calendar.subscribe", profile.pk)
    path = reverse("calendar_subscription_feed", kwargs={"token": token})
    return private({"available": True, "enabled": True, "url": r.build_absolute_uri(path)}, status=201)


@extend_schema(responses=bytes)
@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def calendar_subscription_feed(r, token):
    from .hiring import interviews, reminder_enabled

    if settings.SANDBOX or not re.fullmatch(r"[A-Za-z0-9_-]{43}", token):
        raise Http404()
    grant = one(
        CalendarSubscription.objects.select_related("profile__user"),
        digest=sha256(token.encode("ascii")).hexdigest(),
        profile__adult=True, profile__sandbox=None, profile__user__is_active=True,
    )
    user = grant.profile.user
    events = interviews(user).filter(starts__gte=now() - timedelta(days=30))[:250]
    return calendar_file(events, alarm=reminder_enabled(user))


def calendar_file(events, *, alarm, download=False):
    from .hiring import LEGACY_LENGTH

    # External calendars only receive generic titles and time data.
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//VideoJob//Interviews//EN", "CALSCALE:GREGORIAN"]

    def utc(dt):
        return dt.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")

    for item in events:
        lines.extend(
            [
                "BEGIN:VEVENT",
                f"UID:interview-{item.pk}@videojob.smarbiz.sbs",
                "DTSTAMP:" + utc(item.created),
                "DTSTART:" + utc(item.starts),
                "DTEND:" + utc(item.ends or item.starts + LEGACY_LENGTH),
                "SUMMARY:VideoJob Interview",
                *(
                    [
                        "BEGIN:VALARM",
                        "ACTION:DISPLAY",
                        "TRIGGER:-PT15M",
                        "DESCRIPTION:VideoJob Interview",
                        "END:VALARM",
                    ]
                    if alarm
                    else []
                ),
                "END:VEVENT",
            ]
        )
    lines.append("END:VCALENDAR")
    response = HttpResponse(
        "\r\n".join(lines) + "\r\n", content_type="text/calendar; charset=utf-8"
    )
    if download:
        response["Content-Disposition"] = 'attachment; filename="interviews.ics"'
    response["Cache-Control"] = "private, no-store"
    response["Referrer-Policy"] = "no-referrer"
    return response


@extend_schema(responses=dict)
@api_view(["GET"])
def application_export(r, pk):
    role(r.user, "employer")
    a = one(
        permitted(r.user).filter(anonymous=False).exclude(status="withdrawn"), pk=pk
    )
    audit(r.user, "ats.export", pk)
    resp = Response(
        dict(
            job=a.job.title,
            status=a.status,
            profile={k: v for k, v in a.snapshot.items() if k != "application_questions"},
            questions=a.snapshot.get("application_questions", []),
            answers=a.answers,
            message=a.message,
        )
    )
    resp["Cache-Control"] = "private, no-store"
    resp["Content-Disposition"] = 'attachment; filename="application.json"'
    return resp
