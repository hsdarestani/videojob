"""Company-specific opt-ins, private referrals, moderated reviews and live Q&A."""

from datetime import timedelta
import os
from urllib.parse import urlsplit
from django.conf import settings
from django.db import transaction
from django.db.models import Count, Exists, OuterRef, Q
from django.utils.timezone import now
from django.utils.dateparse import parse_datetime
from drf_spectacular.utils import extend_schema
from rest_framework import serializers as s
from rest_framework.decorators import api_view
from rest_framework.response import Response
from .accounts import field, number, current
from .discovery import available, feed, popular_employers
from .models import (
    Company,
    Profile,
    Application,
    Talent,
    Programme,
    Attendance,
    Question,
    Review,
    Referral,
    Attribution,
    ProfileVisit,
    Membership,
    Report,
)
from .recruitment import audience, alias
from .views import require, one, audit, role, valid


def visible(p):
    return Company.objects.filter(approved=True, sandbox=p.sandbox).exclude(
        blocked_by=p
    )


def recruiter(p, pk):
    require(p.adult and p.role == "employer")
    return one(visible(p), pk=pk, membership__user=p.user, membership__office_limited=False)


def opted(p, c):
    return audience(c).filter(talent__company=c, pk=p.pk).exists()


def revoke(p, c):
    Talent.objects.filter(candidate=p, company=c).delete()
    Attendance.objects.filter(candidate=p, event__company=c, banned=False).delete()
    Question.objects.filter(seat__candidate=p, seat__event__company=c).update(
        hidden=True
    )
    Review.objects.filter(
        application__candidate=p.user, application__job__company=c
    ).update(published=False)
    Referral.objects.filter(source=p, job__company=c).delete()


@extend_schema(request=dict, responses=dict)
@api_view(["GET", "POST"])
@transaction.atomic
def network(r):
    p = one(Profile.objects.select_for_update(), user=r.user)
    companies = visible(p)
    if p.role == "employer":
        c = recruiter(p, number(r.query_params, "company"))
        people = (
            audience(c).filter(talent__company=c, visibility="visible").order_by("pk")
        )
        if r.method == "POST":
            card = field(r.data, "card", 64)
            for person in people.select_for_update(of=("self",))[:100]:
                if alias(person, c) == card:
                    if current(person, "visits"):
                        ProfileVisit.objects.get_or_create(
                            candidate=person, company=c, day=now().date()
                        )
                    audit(r.user, "pool.view", c.pk)
                    allowed = ("skills", "languages", "hours", "years", "start")
                    return Response(
                        {
                            k: person.preferences[k]
                            for k in allowed
                            if k in person.preferences
                        }
                    )
            return Response(status=404)
        return Response(
            [
                {"card": alias(a, c), "profession": a.profession, "city": a.city}
                for a in people[:100]
            ]
        )
    if r.method == "POST":
        require(p.adult)
        d = r.data
        cmd = d.get("action")
        if cmd == "join":
            c = one(companies, pk=number(d, "company"))
            require(
                d.get("consent") is True
                and p.visibility == "visible"
                and audience(c).filter(pk=p.pk).exists()
            )
            Talent.objects.get_or_create(candidate=p, company=c)
        elif cmd == "leave":
            Talent.objects.filter(candidate=p, company_id=number(d, "company")).delete()
        elif cmd == "review":
            a = one(
                Application,
                candidate=p.user,
                job__company__in=companies,
                pk=number(d, "application"),
            )
            kind = s.ChoiceField(choices=["employee", "process"]).run_validation(
                d.get("kind")
            )
            require(
                d.get("consent") is True
                and not a.anonymous
                and a.status
                in (
                    ["hired"] if kind == "employee" else ["hired", "closed", "rejected"]
                )
            )
            Review.objects.update_or_create(
                application=a,
                kind=kind,
                defaults=dict(
                    published=False,
                    body=field(d, "body", 800),
                    score=s.IntegerField(min_value=1, max_value=5).run_validation(
                        d.get("score")
                    ),
                ),
            )
        elif cmd == "flag":
            review = one(
                Review, pk=number(d, "id"), published=True,
                application__anonymous=False, application__job__company__in=companies,
            )
            Report.objects.get_or_create(
                user=r.user, job=review.application.job,
                reason=f"Review #{review.pk}", resolved=False,
            )
        elif cmd == "remove":
            one(Review, application__candidate=p.user, pk=number(d, "id")).delete()
        elif cmd == "refer":
            job = one(available(p), pk=number(d, "job"))
            link, _ = Referral.objects.get_or_create(source=p, job=job)
            return Response({"code": link.code, "title": job.title})
        elif cmd == "attribute":
            code = s.UUIDField().run_validation(d.get("code"))
            ref = one(
                Referral.objects.exclude(source=p),
                code=code,
                source__sandbox=p.sandbox,
                source__user__is_active=True,
                job__in=available(p),
            )
            a = one(
                Application,
                candidate=p.user,
                job=ref.job,
                created__gte=ref.created,
                status="submitted",
            )
            require(d.get("consent") is True and not a.anonymous)
            if not Attribution.objects.get_or_create(
                application=a, defaults={"referral": ref}
            )[1]:
                return Response({"detail": "Already attributed"}, 409)
        else:
            raise s.ValidationError("Invalid action")
        audit(r.user, "network." + cmd, p.pk)
    day = now()
    daily = current(p, "daily")
    visits = current(p, "visits")
    pool = Talent.objects.filter(candidate=p)
    return Response(
        {
            "companies": list(companies.order_by("name").values("id", "name")[:100]),
            "pool": list(pool.values("company_id", "company__name")),
            "visits": (
                list(
                    ProfileVisit.objects.filter(candidate=p, company__in=companies)
                    .order_by("-day")
                    .values("company__name", "day")[:20]
                )
                if visits
                else []
            ),
            "reviews": list(
                Review.objects.filter(
                    published=True,
                    application__anonymous=False,
                    application__job__company__in=companies,
                )
                .order_by("-id")
                .values("id", "application__job__company__name", "kind", "score", "body")[:50]
            ),
            "own": list(
                Review.objects.filter(application__candidate=p.user).values(
                    "id", "kind", "score", "body", "published"
                )
            ),
            "eligible": list(
                Application.objects.filter(
                    candidate=p.user,
                    job__company__in=companies,
                    anonymous=False,
                    status__in=["hired", "closed", "rejected"],
                ).values("id", "job__title", "status")[:100]
            ),
            "deadlines": list(
                available(p)
                .filter(
                    signal__profile=p,
                    signal__kind="save",
                    expires__lte=day + timedelta(days=7),
                )
                .exclude(application__candidate=p.user)
                .order_by("expires")
                .values("id", "title", "expires")[:50]
            ) if current(p, "deadlines") else [],
            "daily": (
                [
                    {"title": j["title"], "id": j["id"], "city": j["city"]}
                    for j in feed(p, {}, digest_day=day.date())
                ]
                if daily
                else []
            ),
            "popular": popular_employers(p),
        }
    )


def provider_allowed(url):
    if not url or "\\" in url or any(ord(c) < 33 for c in url):
        return False
    try:
        parts = urlsplit(url)
        hosts = os.environ.get("VJ_COURSE_HOSTS", "").lower().split(",")
        return bool(parts.netloc and parts.scheme == "https"
                    and parts.netloc.lower() == parts.hostname and parts.hostname in hosts)
    except ValueError:
        return False


class EventForm(s.ModelSerializer):
    fair = s.IntegerField(source="fair_id", min_value=1, max_value=2**63 - 1, allow_null=True, required=False)
    capacity = s.IntegerField(min_value=1, max_value=500)

    class Meta:
        model = Programme
        fields = [
            "id",
            "kind",
            "title",
            "description",
            "company",
            "capacity",
            "starts",
            "ends",
            "published",
            "fair",
            "provider",
        ]
        read_only_fields = ["published", "company"]

    def validate(self, d):
        if d.get("provider") and (d["kind"] != "course" or not provider_allowed(d["provider"])):
            raise s.ValidationError("Approved HTTPS course provider required")
        for k in ("starts", "ends"):
            raw = self.initial_data.get(k)
            if (
                not isinstance(raw, str)
                or not parse_datetime(raw)
                or parse_datetime(raw).tzinfo is None
            ):
                raise s.ValidationError("Explicit UTC offset required")
        if not now() < d["starts"] < d["ends"] <= d["starts"] + timedelta(days=7):
            raise s.ValidationError("Invalid event dates")
        return d


def programme(p):
    q = Programme.objects.filter(company__in=visible(p))
    if p.role == "employer":
        return q.filter(company__membership__user=p.user, company__membership__office_limited=False)
    return q.filter(published=True, ends__gt=now()).filter(
        Q(fair=None) | Q(fair__published=True, fair__company__in=visible(p))
    )


def programme_rows(q, p, *, include_management=False):
    q = q.select_related("company", "fair").annotate(
        occupied=Count("attendance", filter=Q(attendance__banned=False)),
        registered=Exists(Attendance.objects.filter(candidate=p, event_id=OuterRef("pk"), banned=False)),
    )
    if include_management:
        q = q.annotate(manageable=Exists(
            Membership.objects.filter(user=p.user, company_id=OuterRef("company_id"), office_limited=False),
        ))
    return [
        dict(
            EventForm(e).data, organization=e.company.name,
            provider=e.provider if provider_allowed(e.provider) else None,
            fair_title=e.fair.title if e.fair_id else None, occupied=e.occupied,
            registered=e.registered,
            video_live=e.kind == "live" and not settings.SANDBOX and p.sandbox is None,
            **({"manageable": e.manageable} if include_management else {}),
        )
        for e in q.order_by("starts", "pk")[:100]
    ]


@extend_schema(responses=dict)
@api_view(["GET"])
def agenda(r, pk):
    p = r.user.profile
    require(p.adult)
    fair = one(Programme, pk=pk, kind="fair", published=True,
               company__in=visible(p), ends__gt=now())
    booths = Programme.objects.filter(fair=fair, published=True, company__in=visible(p), ends__gt=now())
    registered = fair.attendance_set.filter(candidate=p, banned=False).exists()
    return Response({
        "title": fair.title, "registered": registered,
        "sessions": programme_rows(booths, p, include_management=p.role == "employer"),
    }, headers={"Cache-Control": "private, no-store"})


@extend_schema(
    operation_id="programme_list", methods=["GET"], responses=EventForm(many=True)
)
@extend_schema(
    operation_id="programme_propose",
    methods=["POST"],
    request=EventForm,
    responses=EventForm,
)
@api_view(["GET", "POST"])
def events(r):
    p = r.user.profile
    if r.method == "POST":
        c = recruiter(p, number(r.data, "company"))
        form = valid(EventForm, r)
        data = form.validated_data
        if data.get("fair_id"):
            require(data["kind"] == "live")
            one(Programme, pk=data["fair_id"], kind="fair", published=True,
                company__in=visible(p), starts__lte=data["starts"], ends__gte=data["ends"])
        item = form.save(company=c)
        audit(r.user, "programme.proposed", item.pk)
        return Response(EventForm(item).data, 201)
    if p.role == "employer" and r.query_params.get("fairs"):
        return Response(list(Programme.objects.filter(
            company__in=visible(p), kind="fair", published=True, ends__gt=now()
        ).order_by("starts").values("id", "title", "company__name", "starts", "ends")[:100]))
    return Response(programme_rows(programme(p), p))


@extend_schema(request=dict, responses=dict)
@api_view(["GET", "POST"])
@transaction.atomic
def room(r, pk):
    p = one(Profile.objects.select_for_update(), user=r.user)
    require(p.adult)
    event = one(programme(p).select_for_update(of=("self",)), pk=pk)
    host = p.role == "employer"
    seats = event.attendance_set
    seat = seats.filter(candidate=p).first()
    d = r.data
    cmd = d.get("action") if r.method == "POST" else "read"
    if cmd == "cancel" and not host:
        seats.filter(candidate=p, banned=False).delete()
        Attendance.objects.filter(event__fair=event, candidate=p, banned=False).delete()
        audit(r.user, "programme.cancel", pk)
        return Response(status=204)
    require(not seat or not seat.banned)
    if event.fair_id and cmd != "close":
        require(event.fair.published and event.fair.company in visible(p))
        if not host:
            require(event.fair.ends > now() and Attendance.objects.filter(event=event.fair, candidate=p, banned=False).exists())
    if cmd == "register" and not host:
        require(d.get("consent") is True)
        if not seat and seats.filter(banned=False).count() >= event.capacity:
            return Response({"detail": "Full"}, 409)
        seats.get_or_create(candidate=p)
        audit(r.user, "programme.register", pk)
        return Response(status=204)
    if cmd == "close" and host:
        event.published = False
        event.save(update_fields=["published"])
        audit(r.user, "programme.close", pk)
        return Response(status=204)
    require((host or seat) and event.published and event.starts <= now() < event.ends)
    questions = Question.objects.filter(
        seat__event=event, seat__banned=False, hidden=False
    )
    if cmd == "ask" and not host:
        require(questions.filter(seat=seat).count() < 20)
        Question.objects.create(seat=seat, body=field(d, "body", 500))
    elif cmd in ("answer", "hide", "ban") and host:
        question = one(questions, pk=number(d, "id"))
        if cmd == "answer":
            question.answer = field(d, "answer", 800)
            question.save(update_fields=["answer"])
        elif cmd == "hide":
            question.hidden = True
            question.save(update_fields=["hidden"])
        else:
            seats.filter(pk=question.seat_id).update(banned=True)
    elif cmd != "read":
        raise s.ValidationError("Invalid action")
    if cmd != "read":
        audit(r.user, "room." + cmd, event.pk)
    if not host:
        questions = questions.filter(Q(seat=seat) | ~Q(answer=""))
    return Response(
        list(questions.order_by("-pk").values("id", "body", "answer")[:100])
    )
