"""Private account, consent and company access management."""

from datetime import timedelta
from secrets import token_urlsafe
from django.conf import settings
from django.contrib.auth import logout
from django.db import transaction
from django.utils.crypto import salted_hmac
from django.utils.timezone import now
from rest_framework import serializers as s
from rest_framework.decorators import api_view
from rest_framework.response import Response
from drf_spectacular.utils import extend_schema
from .models import (
    Audit,
    Membership,
    RecruiterLink,
    Company,
    CV,
    Choice,
    Profile,
    User,
    Device,
    ProfileVisit,
    Talent,
    Review,
    Attendance,
    Reservation,
    Ticket,
    Attribution,
    Agreement,
    HireFeedback,
    AIAttempt,
)
from .views import one, require, audit, role


class CompanyLookup(s.Serializer):
    id = s.IntegerField()
    name = s.CharField()


class CompanyLookupQuery(s.Serializer):
    q = s.CharField(min_length=2, max_length=100)


@extend_schema(request=CompanyLookupQuery, responses=CompanyLookup(many=True))
@api_view(["POST"])
def companies_to_block(r):
    profile = role(r.user, "candidate")
    query = CompanyLookupQuery(data=r.data)
    query.is_valid(raise_exception=True)
    companies = Company.objects.filter(
        sandbox=profile.sandbox, approved=True, name__icontains=query.validated_data["q"]
    ).exclude(blocked_by=profile).order_by("name", "pk").values("id", "name")[:20]
    from .hiring import private
    return private(CompanyLookup(companies, many=True).data)


def number(d, key):
    return s.IntegerField(min_value=1, max_value=2**63 - 1).run_validation(d.get(key))


def field(d, key, n):
    return s.CharField(max_length=n).run_validation(d.get(key))


def current(p, key):
    return (
        Choice.objects.filter(profile=p, purpose=key, version=p.consent_version)
        .order_by("-pk")
        .values_list("enabled", flat=True)
        .first()
        is True
    )


def additional_export(user):
    p = user.profile
    return {
        "choices": list(
            Choice.objects.filter(profile=p).values(
                "purpose", "version", "enabled", "created"
            )
        ),
        "resumes": list(CV.objects.filter(candidate=p).values()),
        "reviews": list(Review.objects.filter(application__candidate=user).values()),
        "events": list(Attendance.objects.filter(candidate=p).values()),
        "questions": list(
            p.attendance_set.filter(question__isnull=False).values(
                "event_id", "question__body", "question__answer"
            )
        ),
        "shifts": list(Reservation.objects.filter(candidate=user).values()),
        "talent": list(
            Talent.objects.filter(candidate=p).values("company_id", "created")
        ),
        "support": list(Ticket.objects.filter(author=user).values()),
        "referrals": list(
            Attribution.objects.filter(application__candidate=user).values(
                "application_id", "created"
            )
        ),
        "agreements": list(
            Agreement.objects.filter(
                application__candidate=user, delivered__isnull=False
            ).values(
                "reference", "terms", "digest", "delivered", "acknowledged", "signed"
            )
        ),
        "feedback": list(
            HireFeedback.objects.filter(application__candidate=user).values()
        ),
        "ai": list(
            AIAttempt.objects.filter(actor=user).values(
                "purpose", "state", "created", "reviewed_at"
            )
        ),
    }


@extend_schema(request=dict, responses=dict)
@api_view(["GET", "POST"])
@transaction.atomic
def privacy(r):
    p = one(Profile.objects.select_for_update(), user=r.user)
    from .identity import public_policy

    mail_ready = bool(public_policy())
    if r.method == "POST":
        cmd = r.data.get("action")
        if cmd == "signout":
            u = one(User.objects.select_for_update(), pk=r.user.pk)
            secret = s.CharField(max_length=128, trim_whitespace=False).run_validation(
                r.data.get("password")
            )
            require(
                not settings.SANDBOX and len(secret) <= 128 and u.check_password(secret)
            )
            # Rotate the salted session authentication hash, including other web sessions.
            u.set_password(secret)
            u.save(update_fields=["password"])
            Device.objects.filter(user=u).delete()
            audit(u, "sessions.revoked", u.pk)
            logout(r)
            return Response(status=204)
        require(
            (cmd in ["daily", "visits", "deadlines", "learning"]
             or (cmd == "application_mail" and mail_ready))
            and p.adult
            and p.role == "candidate"
            and type(r.data.get("enabled")) is bool
        )
        entry = Choice.objects.create(
            profile=p, purpose=cmd, enabled=r.data["enabled"], version=p.consent_version
        )
        if cmd == "visits" and not entry.enabled:
            ProfileVisit.objects.filter(candidate=p).delete()
        audit(r.user, "consent." + cmd, entry.pk)
    return Response(
        dict(
            version=p.consent_version,
            daily=current(p, "daily"),
            deadlines=current(p, "deadlines"),
            learning=current(p, "learning"),
            application_mail=current(p, "application_mail") if mail_ready else None,
            visits=current(p, "visits"),
            adult=p.adult,
            devices=Device.objects.filter(
                user=r.user, created__gt=now() - timedelta(days=1)
            ).count(),
            blocked=list(p.blocked.values("name", "id")),
            activity=list(
                Audit.objects.filter(actor=r.user)
                .order_by("-id")
                .values("action", "created")[:12]
            ),
        )
    )


@extend_schema(request=dict, responses=dict)
@api_view(["GET", "POST"])
@transaction.atomic
def cvs(r):
    p = one(Profile.objects.select_for_update(), user=r.user, role="candidate")
    q = CV.objects.filter(candidate=p)
    if r.method == "POST":
        require(p.adult)
        d = r.data
        cmd = d.get("action")
        if cmd == "create":
            title = field(d, "title", 80)
            if q.count() >= 30 or q.filter(title=title).exists():
                raise s.ValidationError("Check number and title of versions")
            item = q.create(candidate=p, title=title, body=field(d, "body", 5000))
        else:
            item = one(q, pk=number(d, "id"))
            if cmd == "approve":
                require(d.get("consent") is True)
                item.approved = True
                item.save()
            elif cmd == "use":
                require(item.approved and d.get("consent") is True)
                p.preferences = {**p.preferences, "cv": item.body}
                p.save(update_fields=["preferences"])
            elif cmd == "delete":
                if p.preferences.get("cv") == item.body:
                    p.preferences.pop("cv")
                    p.save(update_fields=["preferences"])
                item.delete()
            else:
                raise s.ValidationError("Unknown action")
        audit(r.user, "cv." + cmd, p.pk)
    return Response(
        list(
            q.order_by("-created").values("id", "title", "body", "approved", "created")
        )
    )


def address(value):
    return salted_hmac(
        "vj.recruiter", value.lower() if "@" in value else value, algorithm="sha256"
    ).hexdigest()


@extend_schema(request=dict, responses=dict)
@api_view(["GET", "POST"])
@transaction.atomic
def team(r):
    p = role(r.user, "employer")
    require(p.adult and not settings.SANDBOX and p.sandbox is None)
    d = r.data if r.method == "POST" else r.query_params
    cmd = d.get("action") if r.method == "POST" else "list"
    if cmd == "join":
        token = field(d, "token", 100)
        link = one(
            RecruiterLink,
            digest=address(token),
            recipient=address(r.user.email),
            created__gt=now() - timedelta(days=1),
        )
        c = one(
            Company.objects.select_for_update(),
            pk=link.company_id,
            sandbox=None,
            approved=True,
        )
        link = one(RecruiterLink.objects.select_for_update(), pk=link.pk)
        require(
            Membership.objects.filter(
                company=c, user=link.issuer, owner=True, user__is_active=True
            ).exists()
        )
        require(
            Audit.objects.filter(actor=r.user, action="email.verified").exists()
            and r.user.username == r.user.email
        )
        member, created = Membership.objects.get_or_create(company=c, user=r.user)
        if created and link.office_locations is not None:
            from .offices import set_scope
            allowed = {location.casefold() for location in c.locations}
            set_scope(member, [location for location in link.office_locations if location.casefold() in allowed])
        link.delete()
        audit(r.user, "recruiter.join", c.pk)
        return Response({"company": c.name})
    c = one(
        Company.objects.select_for_update(of=("self",)),
        pk=number(d, "company"),
        sandbox=None,
        approved=True,
        membership__owner=True,
        membership__user=r.user,
    )
    team = c.membership_set.filter(owner=False)
    links = c.recruiterlink_set.filter(created__gt=now() - timedelta(days=1))
    from .offices import scope_locations, set_scope
    result = {}
    if cmd == "invite":
        email = s.EmailField(max_length=150).run_validation(d.get("email"))
        require(links.count() < 50 and email.lower() != r.user.email.lower())
        token = token_urlsafe(32)
        links.filter(recipient=address(email)).delete()
        RecruiterLink.objects.create(
            company=c, issuer=r.user, recipient=address(email), digest=address(token),
            office_locations=scope_locations(c, d.get("offices"))
        )
        result["token"] = token
    elif cmd == "cancel":
        one(links, pk=number(d, "id")).delete()
    elif cmd == "scope":
        require("offices" in d)
        grant = one(team.select_for_update(), pk=number(d, "id"))
        set_scope(grant, scope_locations(c, d["offices"]))
    elif cmd == "remove":
        grant = one(team.select_for_update(), pk=number(d, "id"))
        links.filter(recipient=address(grant.user.email)).delete()
        audit(r.user, "recruiter.revoked", grant.user_id)
        grant.delete()
    elif cmd != "list":
        raise s.ValidationError("Unknown action")
    if cmd != "list":
        audit(r.user, "team." + cmd, c.pk)
    result.update(
        members=[dict(id=m.pk, user__email=m.user.email, offices=list(m.office_grants.values_list("city",flat=True)) if m.office_limited else None) for m in team.select_related("user")],
        pending=list(links.values("id", "created", "office_locations")),
    )
    return Response(result)
