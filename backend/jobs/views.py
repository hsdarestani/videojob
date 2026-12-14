from rest_framework import serializers
from . import schema as doc
from secrets import token_urlsafe
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as Invalid
from django.db import IntegrityError, transaction
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.shortcuts import get_object_or_404 as one
from rest_framework.authentication import SessionAuthentication
from django.utils.timezone import now
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied, ValidationError
from drf_spectacular.utils import extend_schema, OpenApiParameter
from .models import (
    User,
    Device,
    Membership,
    Company,
    Profile,
    Audit,
    Application,
    Report,
    Job,
    Signal,
    Asset,
    Event,
    Invitation,
    Communication, ConversationRead, MessageRequest,
    Ticket,
)
from .auth import digest
from .serializers import (
    Credentials,
    Candidate,
    Organization,
    Submission,
    Vacancy,
    Discussion,
)
from .discovery import feed, available
from .events import signal_update


def health(request):
    from django.db import connection

    with connection.cursor() as c:
        c.execute("SELECT 1")
    return JsonResponse({"service": "videojob", "ok": True})


def csrf(request):
    return JsonResponse({"csrf": get_token(request)}, headers={"Cache-Control": "private, no-store"})


def require(condition):
    if not condition:
        raise PermissionDenied()


def valid(cls, request, **kwargs):
    obj = cls(data=request.data, **kwargs)
    obj.is_valid(raise_exception=True)
    return obj


def audit(user, action, pk):
    Audit.objects.create(actor=user, action=action, reference=str(pk))


def role(user, expected):
    p = one(Profile, user=user)
    require(p.role == expected)
    return p


@extend_schema(request=Credentials, responses=Candidate)
@api_view(["POST"])
@permission_classes([AllowAny])
def account(r, action):
    SessionAuthentication().enforce_csrf(r)
    from django.conf import settings
    from .store_review import REVIEW_ACCOUNTS, reviewer

    if settings.SANDBOX:
        raw = r.data if isinstance(r.data, dict) else {}
        raw_email = raw.get("email")
        require(
            action == "login" and isinstance(raw_email, str)
            and raw_email.strip().lower() in REVIEW_ACCOUNTS.values()
        )
    d = valid(Credentials, r).validated_data
    require(not settings.SANDBOX or d["device"])
    email = d["email"].lower()
    password = d["password"]
    review_login = action == "login" and email in REVIEW_ACCOUNTS.values()
    if action == "register":
        from .identity import enabled

        require(settings.DEV and not settings.PUBLIC_ENROLLMENT and not enabled())
        if not d.get("role") or not d["consent"] or not d.get("age"):
            raise ValidationError("Consent and 16+ required")
        try:
            with transaction.atomic():
                validate_password(password, User(username=email, email=email))
                u = User.objects.create_user(
                    username=email, email=email, password=password
                )
                Profile.objects.create(
                    user=u,
                    role=d["role"],
                    adult=d["age"] == "adult",
                    consent_version="sandbox-1",
                )
                audit(u, "registered", u.pk)
        except (Invalid, IntegrityError):
            raise ValidationError("Registration unavailable. Check email and password.")
    elif action == "login":
        u = authenticate(username=email, password=password)
    else:
        raise ValidationError()
    require(u and u.is_active and hasattr(u, "profile"))
    if review_login:
        require(reviewer(u))
    data = Candidate(u.profile).data
    if d["device"]:
        token = token_urlsafe(40)
        Device.objects.create(user=u, digest=digest(token.encode()))
        data["token"] = token
    else:
        login(r, u)
    return Response(data)


class ErasureConfirmation(serializers.Serializer):
    password = serializers.CharField(trim_whitespace=False, max_length=128, write_only=True)
    consent = serializers.BooleanField()


@extend_schema(request=Candidate, responses=Candidate, methods=["GET", "PATCH", "POST"])
@extend_schema(request=ErasureConfirmation, responses={202: dict, 204: None}, methods=["DELETE"])
@api_view(["GET", "PATCH", "DELETE", "POST"])
def me(r):
    u = r.user
    if r.method == "POST":
        if r.auth:
            r.auth.delete()
        logout(r)
        return Response(status=204)
    p = one(Profile, user=u)
    if r.method == "DELETE":
        from django.conf import settings

        submitted = valid(ErasureConfirmation, r).validated_data
        require(submitted["consent"] and not settings.SANDBOX and p.sandbox is None)
        with transaction.atomic():
            one(Profile.objects.select_for_update(), pk=p.pk, sandbox=None)
            u = one(User.objects.select_for_update(), pk=u.pk, is_active=True, is_staff=False)
            require(not u.is_superuser and u.check_password(submitted["password"]))
            if Membership.objects.filter(user=u, owner=True).exists():
                ticket, created = Ticket.objects.get_or_create(
                    author=u,
                    subject="Account deletion request",
                    body="Account deletion requested after password confirmation. Review company ownership before processing.",
                    resolved=False,
                )
                if created:
                    audit(u, "erasure.requested", ticket.pk)
                return Response({"status": "review_requested"}, status=202)
            from .media import erase

            for a in Asset.objects.filter(owner=u):
                erase(a)
            audit(u, "erasure", u.pk)
            u.delete()
        logout(r)
        return Response(status=204)
    if r.method == "PATCH":
        s = valid(Candidate, r, instance=p, partial=True)
        if not p.adult:
            require(s.validated_data.get("visibility", "private") == "private")
        s.save()
        audit(u, "preferences", u.pk)
    return Response({**Candidate(p).data, "email": u.email, "adult": p.adult,
                     "legal_version": p.consent_version})


@extend_schema(responses=dict)
@api_view(["GET"])
def export(r):
    from .hiring import hiring_export

    u = r.user
    from .accounts import additional_export

    audit(u, "export", u.pk)
    return Response(
        dict(
            hiring=hiring_export(u),
            **additional_export(u),
            email=u.email,
            profile=Candidate(Profile.objects.get(user=u)).data,
            applications=list(Application.objects.filter(candidate=u).values()),
            signals=list(Signal.objects.filter(profile=u.profile).values()),
            communications=Discussion(
                Communication.objects.filter(author=u), many=True
            ).data,
            assets=list(Asset.objects.filter(owner=u).values("id", "kind", "state")),
        )
    )


@extend_schema(request=Organization, responses=Organization)
@api_view(["GET", "POST"])
def companies(r):
    p = role(r.user, "employer")
    if r.method == "GET":
        grants = (
            Membership.objects.filter(user=r.user, company__sandbox=p.sandbox)
            .select_related("company")
            .order_by("pk")
        )
        return Response(
            [{**Organization(g.company).data, "owner": g.owner} for g in grants]
        )
    require(p.adult)
    with transaction.atomic():
        c = valid(Organization, r).save(sandbox=p.sandbox)
        Membership.objects.create(user=r.user, company=c, owner=True)
        audit(r.user, "company.request", c.pk)
    return Response(Organization(c).data, 201)


@extend_schema(operation_id="company_action", request=doc.Toggle, responses=Candidate)
@api_view(["POST"])
@transaction.atomic
def company_action(r, pk, action):
    p = role(r.user, "candidate")
    p = Profile.objects.select_for_update().get(pk=p.pk)
    require(action in ("block", "follow"))
    enabled = r.data.get("enabled") is not False
    companies = Company.objects.filter(sandbox=p.sandbox)
    if enabled or action == "follow":
        companies = companies.filter(approved=True)
    c = one(companies, pk=pk)
    if action == "follow":
        require(not p.blocked.filter(pk=pk).exists())
    relation = p.blocked if action == "block" else p.following
    if not enabled:
        relation.remove(c)
    else:
        relation.add(c)
        if action == "block":
            from .community import revoke

            p.following.remove(c)
            revoke(p, c)
    audit(r.user, action, pk)
    return Response(Candidate(p).data)


@extend_schema(request=Vacancy, responses=Vacancy)
@api_view(["GET", "POST"])
def jobs(r):
    if r.method == "POST":
        p = role(r.user, "employer")
        require(p.adult)
        with transaction.atomic():
            form = valid(Vacancy, r, context={"user": r.user})
            company = one(Company.objects.select_for_update(), pk=form.validated_data["company"].pk,
                approved=True, sandbox=p.sandbox, membership__user=r.user)
            from .offices import jobs_for, office_name
            obj = form.save(office=office_name(company, form.validated_data.get("office", "")))
            require(jobs_for(r.user).filter(pk=obj.pk).exists())
            from .entitlements import consume
            consume(obj, r.user)
        audit(r.user, "publish", obj.pk)
        return Response(Vacancy(obj).data, 201)
    if r.user.profile.role == "employer":
        from .offices import jobs_for
        return Response(
            Vacancy(
                jobs_for(r.user)
                .select_related("company")
                .prefetch_related("videos__owner__profile")
                .order_by("-created")[:100],
                many=True,
            ).data
        )
    return Response(feed(r.user.profile, r.query_params))


class VacancyManagement(serializers.Serializer):
    title = serializers.CharField(max_length=140, required=False)
    description = serializers.CharField(max_length=10000, required=False)
    office = serializers.CharField(max_length=100, allow_blank=True, required=False)
    close = serializers.BooleanField(default=False)
    videos = serializers.ListField(child=serializers.UUIDField(), max_length=3, required=False)
    consent = serializers.BooleanField(default=False)

    def validate(self, data):
        if data["close"] and not data["consent"]:
            raise serializers.ValidationError("Confirm closing the vacancy")
        if not data["close"] and not any(k in data for k in ("title", "description", "office", "videos")):
            raise serializers.ValidationError("No changes")
        return data


@extend_schema(request=VacancyManagement, responses=Vacancy)
@api_view(["PATCH"])
@transaction.atomic
def manage_vacancy(r, pk):
    p = role(r.user, "employer")
    require(p.adult)
    data = valid(VacancyManagement, r).validated_data
    scope = Job.objects.filter(company__sandbox=p.sandbox, company__approved=True,
                              company__membership__user=r.user, company__membership__owner=True)
    existing = one(scope, pk=pk)
    clips = None
    if "videos" in data:
        ids = data["videos"]
        # Lock media before the job, matching the revocation path.
        from django.db.models import Q
        existing_ids = Job.videos.through.objects.filter(job_id=pk).values("asset_id")
        clips = list(Asset.objects.select_for_update().filter(
            pk__in=ids, kind="job", approved=True, state="ready"
        ).filter(Q(owner=r.user) | Q(pk__in=existing_ids)).order_by("pk"))
        if len(clips) != len(ids) or len(set(ids)) != len(ids):
            raise ValidationError("Video unavailable")
    if "office" in data:
        from .offices import office_name

        company = one(Company.objects.select_for_update(), pk=existing.company_id, approved=True)
        data["office"] = office_name(company, data["office"])
    job = one(scope.select_for_update(of=("self",)), pk=pk)
    changes = []
    for key in ("title", "description", "office"):
        if key in data:
            setattr(job, key, data[key])
            changes.append(key)
    if clips is not None:
        job.videos.set(clips)
        job.video_order = [str(pk) for pk in data["videos"]]
        changes.append("video_order")
    if data["close"] and (job.expires is None or job.expires > now()):
        job.expires = now()
        changes.append("expires")
    if changes:
        job.save(update_fields=changes)
        audit(r.user, "vacancy.close" if data["close"] else "vacancy.edit", pk)
    return Response(Vacancy(job).data)


@extend_schema(operation_id="interact", request=doc.Toggle, responses={204: None})
@api_view(["POST"])
def interact(r, pk, action):
    p = role(r.user, "candidate")
    job = one(available(p), pk=pk)
    if action == "watch":
        from .accounts import current
        from .models import Choice
        # Record coarse engagement only for an adult who currently opted in.
        if not (p.adult and current(p, "learning")):
            return Response(status=204)
        video = serializers.UUIDField().run_validation(r.data.get("video"))
        clip = one(job.videos, pk=video, kind="job", approved=True, state="ready")
        seconds = serializers.IntegerField(min_value=5, max_value=180).run_validation(r.data.get("seconds"))
        if seconds <= max(5, clip.duration + 1):
            since = Choice.objects.filter(profile=p, purpose="learning", version=p.consent_version).latest("pk").created
            for kind in ["watch"] + (["watch_long"] if seconds >= 20 else []):
                signal, _ = Signal.objects.get_or_create(profile=p, job=job, kind=kind)
                if signal.created < since:
                    Signal.objects.filter(pk=signal.pk).update(created=now())
        return Response(status=204)
    if action == "play":
        from .ats_bridge import sandbox

        require(sandbox(p))
        video = serializers.UUIDField().run_validation(r.data.get("video"))
        one(job.videos, pk=video, kind="job", approved=True, state="ready")
        Signal.objects.get_or_create(profile=p, job=job, kind="play")
        return Response(status=204)
    if action == "save":
        folder = r.data.get("folder", "")
        if not isinstance(folder, str) or len(folder.strip()) > 60:
            raise ValidationError("Invalid folder")
    if action == "report":
        reason = r.data.get("reason")
        if not isinstance(reason, str) or not reason.strip():
            raise ValidationError()
        report, created = Report.objects.get_or_create(user=r.user, job=job,
            reason=reason.strip()[:1000], resolved=False)
        if created:
            audit(r.user, "report.created", report.pk)
    else:
        require(action in ("like", "save", "skip", "view", "disinterest"))
        if r.data.get("enabled") is False:
            Signal.objects.filter(profile=p, job=job, kind=action).delete()
        else:
            Signal.objects.update_or_create(
                profile=p,
                job=job,
                kind=action,
                defaults=(
                    {"folder": folder.strip()}
                    if action == "save" and "folder" in r.data
                    else {}
                ),
            )
    return Response(status=204)


@extend_schema(request=Submission, responses=dict)
@api_view(["POST"])
def apply(r, pk):
    p = role(r.user, "candidate")
    d = valid(Submission, r).validated_data
    require(d["consent"] and p.adult)
    with transaction.atomic():
        p = one(Profile.objects.select_for_update(), pk=p.pk, role="candidate")
        require(p.adult)
        job = one(available(p).select_for_update(of=("self",)), pk=pk)
        if not p.profession.strip() or not p.city.strip():
            raise ValidationError("Complete profile")
        if len(d["answers"]) != len(job.questions):
            raise ValidationError("Answer all questions")
        if Application.objects.filter(job=job, candidate=r.user).exists():
            return Response({"detail": "Duplicate"}, 409)
        anon = d["anonymous"]
        if d["instant"]:
            require(
                p.visibility == "visible" and p.preferences.get("instant") is True
                and not anon and not job.questions and not d["documents"] and not d["message"]
            )
        if p.visibility == "anonymous" and not anon:
            require(r.data.get("share_identity") is True)
        if anon and (d["documents"] or d["message"] or d["answers"]):
            raise ValidationError(
                "Free text and files unavailable for anonymous submissions"
            )
        docs = Asset.objects.select_for_update().filter(
            owner=r.user,
            pk__in=d["documents"],
            kind__in=["cv", "certificate", "photo", "intro"],
            state="ready",
            approved=True,
        )
        # Lock approved rows until the grants commit, in stable order.
        docs = list(docs.order_by("pk"))
        require(len(docs) == len(d["documents"]))
        require(sum(d.kind == "photo" for d in docs) <= 1)
        require(sum(d.kind == "intro" for d in docs) <= 1)
        snap = {
            "profession": p.profession,
            "city": p.city,
            "employment": p.employment,
            "email": r.user.email,
            "application_questions": list(job.questions),
            "preferences": {
                k: v
                for k, v in p.preferences.items()
                if k not in ["instant", "interests", "distance", "relocate"]
            },
        }
        invitation = None
        if p.availability in ("active", "open") and p.visibility in ("anonymous", "visible"):
            invitation = Invitation.objects.select_for_update().filter(
                job=job, candidate=r.user, accepted=False
            ).first()
        a = Application.objects.create(
            candidate=r.user,
            job=job,
            snapshot=snap,
            message=d["message"],
            answers=d["answers"],
            anonymous=anon,
            status="match" if invitation else "submitted",
        )
        a.documents.set(docs)
        if invitation:
            invitation.accepted = True
            invitation.save(update_fields=["accepted"])
        record(a, r.user)
    return Response({"id": a.pk, "status": a.status}, 201)


def record(a, u):
    event = Event.objects.create(application=a, status=a.status)
    audit(u, "application." + a.status, a.pk)
    signal_update(a)
    from .identity import application_mail_ready

    if application_mail_ready(event.status):
        from .tasks import deliver_application_mail

        transaction.on_commit(lambda: deliver_application_mail.delay(event.pk), robust=True)


def permitted(user):
    q = Application.objects.select_related(
        "job__company", "candidate__profile"
    ).prefetch_related("event_set", "documents")
    if user.profile.role == "candidate":
        return q.filter(candidate=user)
    from django.db.models import Exists, OuterRef

    blocked = Profile.objects.filter(
        user_id=OuterRef("candidate_id"), blocked=OuterRef("job__company_id")
    )
    from .offices import jobs_for
    return q.filter(
        job__in=jobs_for(user), job__company__approved=True,
        job__company__sandbox=user.profile.sandbox,
        candidate__is_active=True, candidate__profile__sandbox=user.profile.sandbox,
    ).filter(~Exists(blocked))


@extend_schema(
    responses=doc.Entry(many=True),
    parameters=[
        OpenApiParameter("limit", int),
        OpenApiParameter("before", int),
        OpenApiParameter("skill", str),
        OpenApiParameter("search", str),
        OpenApiParameter("stage", str),
        OpenApiParameter("sort", str),
        OpenApiParameter("application", int),
        OpenApiParameter("after", int),
        OpenApiParameter("activity", int),
        OpenApiParameter("unread", int),
    ],
)
@api_view(["GET"])
def applications(r):
    result = []
    q = permitted(r.user)
    from django.db.models import BigIntegerField, Count, OuterRef, Subquery, Value, Q
    from django.db.models.functions import Coalesce
    candidate = r.user.profile.role == "candidate"
    visible_messages = Communication.objects.filter(application_id=OuterRef("pk"))
    if candidate:
        visible_messages = visible_messages.exclude(kind="note")
    else:
        visible_messages = visible_messages.exclude(application__status="withdrawn").exclude(kind="note")
    marker = ConversationRead.objects.filter(application_id=OuterRef("pk"), reader=r.user)
    q = q.annotate(
        last_seen=Coalesce(Subquery(marker.values("through")[:1]), Value(0), output_field=BigIntegerField()),
        latest=Subquery(visible_messages.order_by("-pk").values("pk")[:1]),
    )
    unseen = visible_messages.exclude(author=r.user).filter(pk__gt=OuterRef("last_seen"))
    q = q.annotate(unread=Subquery(unseen.values("application").annotate(n=Count("pk")).values("n")))
    number = serializers.IntegerField(min_value=1, max_value=2**63 - 1)
    if "after" in r.query_params:
        q = q.filter(pk__gt=number.run_validation(r.query_params["after"]))
    if "application" in r.query_params:
        q = q.filter(pk=number.run_validation(r.query_params["application"]))
    if r.query_params.get("unread") == "1":
        q = q.filter(unread__gt=0)
    if r.query_params.get("stage"):
        q = q.filter(status=r.query_params["stage"])
    search = r.query_params.get("search", "").strip()[:150]
    if search:
        match = Q(job__title__icontains=search) | Q(job__company__name__icontains=search) | Q(job__city__icontains=search)
        if not candidate:
            match |= Q(anonymous=False, snapshot__profession__icontains=search) & ~Q(status="withdrawn")
        q = q.filter(match)
    skill = r.query_params.get("skill", "").strip().casefold()
    if skill:
        require(r.user.profile.role == "employer")
        q = q.filter(anonymous=False).exclude(status="withdrawn")
    from rest_framework.serializers import IntegerField

    limit = IntegerField(min_value=1, max_value=100).run_validation(
        r.query_params.get("limit", 100)
    )
    sort = r.query_params.get("sort")
    ordering = ("pk",) if sort == "oldest" else ("-pk",)
    if sort == "activity":
        q = q.annotate(activity=Coalesce("latest", Value(0), output_field=BigIntegerField()))
        ordering = ("-activity", "-pk")
    if "before" in r.query_params:
        before = number.run_validation(r.query_params["before"])
        if sort == "activity":
            cursor = IntegerField(min_value=0, max_value=2**63-1).run_validation(r.query_params.get("activity"))
            q = q.filter(Q(activity__lt=cursor) | Q(activity=cursor, pk__lt=before))
        else:
            q = q.filter(pk__lt=before)
    # Fetch only IDs and skill snapshots while filtering. Never prefetch
    # documents or history for non-matches.
    if skill:
        matches = []
        for pk, snapshot in (
            q.order_by(*ordering).values_list("pk", "snapshot").iterator(chunk_size=100)
        ):
            if any(
                skill == v.casefold()
                for v in snapshot.get("preferences", {}).get("skills", [])
            ):
                matches.append(pk)
                if len(matches) == limit:
                    break
        q = q.filter(pk__in=matches)
    rows = list(q.order_by(*ordering)[:limit])
    previews = Communication.objects.in_bulk([a.latest for a in rows if a.latest])
    for a in rows:
        last = previews.get(a.latest)
        hide = r.user != a.candidate and (a.anonymous or a.status == "withdrawn")
        visible = [
            d for d in a.documents.all()
            if not hide and d.owner_id == a.candidate_id and d.approved and d.state == "ready"
            and (r.user == a.candidate or a.status not in ("closed", "rejected"))
        ]
        result.append(
            dict(
                id=a.pk,
                job=a.job.title,
                city=a.job.city,
                logo=a.job.company.logo_id,
                unread=a.unread or 0,
                preview=dict(id=last.pk, text=last.text[:160], at=last.created, mine=last.author_id == r.user.id) if last else None,
                job_id=a.job_id,
                company=a.job.company.name,
                company_id=a.job.company_id,
                status=a.status,
                anonymous=a.anonymous,
                profile={} if hide else {
                    k: v for k, v in a.snapshot.items() if k != "application_questions"
                },
                message="" if hide else a.message,
                questions=[] if hide else a.snapshot.get("application_questions", []),
                answers=[] if hide else a.answers,
                documents=[d.pk for d in visible if d.kind in ("cv", "certificate")],
                photo=next((d.pk for d in visible if d.kind == "photo"), None),
                intro=next((d.pk for d in visible if d.kind == "intro"), None),
                history=[
                    dict(status=e.status, at=e.created)
                    for e in sorted(a.event_set.all(), key=lambda event: event.pk)
                ],
            )
        )
    from .hiring import private
    return private(result)


@extend_schema(request=doc.Consent, responses=dict)
@api_view(["POST"])
@transaction.atomic
def transition(r, pk, action):
    a = one(permitted(r.user).select_for_update(of=("self",)), pk=pk)
    require(a.status not in ["withdrawn", "hired", "closed", "rejected"])
    if a.candidate == r.user:
        if action == "reveal":
            require(a.anonymous and r.data.get("consent") is True)
            a.anonymous = False
            a.save()
            audit(r.user, "disclosure", pk)
            signal_update(a)
            return Response(status=204)
        require(action == "withdrawn")
    else:
        require(
            action
            in [
                "viewed",
                "review",
                "shortlist",
                "match",
                "interview_requested",
                "interview_completed",
                "trial",
                "offer",
                "negotiation",
                "hired",
                "rejected",
            ]
        )
        if a.status == "signed":
            require(action == "hired")
        if a.status == "contract_received":
            require(action == "rejected")
        if action in ("offer", "negotiation", "hired"):
            require(
                not a.anonymous and r.user.profile.adult and a.candidate.profile.adult
            )
            one(
                Membership.objects.select_for_update(),
                user=r.user,
                company_id=a.job.company_id,
                owner=True,
            )
        if action == "hired":
            require(
                a.status == "signed"
                or (
                    a.status == "offer"
                    and not a.agreement_set.filter(voided=None).exists()
                )
            )
        if a.agreement_set.filter(voided=None).exists() and a.status != "signed":
            require(action == "rejected")
    if action == a.status:
        return Response({"status": action})
    a.status = action
    a.save()
    record(a, r.user)
    return Response({"status": action})


@extend_schema(request=Discussion, responses=Discussion)
@api_view(["GET", "POST"])
@transaction.atomic
def conversation(r, pk):
    from .hiring import private
    scope = permitted(r.user).prefetch_related(None)
    if r.method == "POST":
        scope = scope.select_for_update(of=("self",))
    a = one(scope, pk=pk)
    candidate = a.candidate == r.user
    q = a.communication_set.all().order_by("created", "pk")
    if candidate:
        q = q.exclude(kind="note")
    elif a.status == "withdrawn":
        q = q.filter(kind="note")
    number = serializers.IntegerField(min_value=1, max_value=2**63 - 1)
    if r.method == "GET":
        if "before" in r.query_params:
            q = q.filter(pk__lt=number.run_validation(r.query_params["before"]))
        if "limit" in r.query_params:
            size = serializers.IntegerField(min_value=1, max_value=101).run_validation(r.query_params["limit"])
            q = reversed(list(q.order_by("-pk")[:size]))
        return private(
            [{**Discussion(x).data, "mine": x.author_id == r.user.id,
              "can_accept": (x.author_id == a.candidate_id) != candidate,
              "can_cancel": candidate or x.host_id in (None, r.user.id)} for x in q]
        )
    if "read" in r.data:
        target = one(q.exclude(kind="note"), pk=number.run_validation(r.data["read"]))
        marker, _ = ConversationRead.objects.get_or_create(application=a, reader=r.user)
        if marker.through < target.pk:
            marker.through = target.pk
            marker.save(update_fields=["through"])
        return Response(status=204)
    require(a.status not in ("withdrawn", "rejected", "closed"))
    if "accept" in r.data or "cancel" in r.data:
        from .hiring import change_interview

        entry = change_interview(r, a, q)
        if not entry:
            return Response({"detail": "Interview time unavailable"}, 409)
        return Response(Discussion(entry).data)
    form = valid(Discussion, r)
    kind = form.validated_data["kind"]
    key_id = None
    if "request_id" in r.data:
        require(kind == "chat" and "template_id" not in r.data)
        key_id = serializers.UUIDField().run_validation(r.data["request_id"])
        previous = MessageRequest.objects.filter(author=r.user, key=key_id).first()
        if previous:
            prior = one(q, pk=previous.message_id)
            if prior.text != form.validated_data["text"]:
                return Response(status=409)
            return Response(Discussion(prior).data)
    if "template_id" in r.data:
        from .ats import grant

        require(not candidate and kind == "chat" and r.user.profile.adult)
        require(r.user.profile.sandbox == a.job.company.sandbox == a.candidate.profile.sandbox)
        require(a.candidate.is_active and a.candidate.profile.adult)
        grant(r.user, a.job.company)
        key = serializers.IntegerField(min_value=1, max_value=2**63 - 1).run_validation(
            r.data["template_id"]
        )
        template = one(a.job.company.template_set.select_for_update(), pk=key)
        audit(r.user, "ats.template.used", template.pk)
    require(kind != "note" or not candidate)
    require(not a.anonymous or kind == "note")
    if kind == "interview":
        from .hiring import INACTIVE, OFFER

        require(a.status not in INACTIVE + OFFER and r.user.profile.adult)
        require(a.candidate.profile.adult and a.job.company.approved)
        require(not a.candidate.profile.blocked.filter(pk=a.job.company_id).exists())
        require((form.validated_data.get("starts") or now()) > now())
        if a.status != "interview_scheduled":
            a.status = "interview_requested"
            a.save()
            record(a, r.user)
    obj = form.save(
        application=a,
        author=r.user,
        host=r.user if kind == "interview" and not candidate else None,
    )
    if key_id:
        MessageRequest.objects.create(message=obj, author=r.user, key=key_id)
    if kind != "note":
        signal_update(a)
    return Response(Discussion(obj).data, 201)


@extend_schema(responses={200: {"type": "array", "items": {"type": "string"}}})
@api_view(["GET"])
def folders(r):
    p = role(r.user, "candidate")
    visible = available(p).exclude(application__candidate=r.user)
    return Response(
        list(
            Signal.objects.filter(profile=p, kind="save", job__in=visible)
            .exclude(folder="")
            .order_by("folder")
            .values_list("folder", flat=True)
            .distinct()
        )
    )


class CompanyContent(serializers.Serializer):
    logo = serializers.UUIDField(required=False, allow_null=True)
    description = serializers.CharField(max_length=4000, allow_blank=True)
    locations = serializers.ListField(
        child=serializers.CharField(max_length=100), max_length=50, required=False
    )
    benefits = serializers.ListField(
        child=serializers.CharField(max_length=100), max_length=30
    )


@extend_schema(request=CompanyContent, responses=Organization)
@api_view(["PATCH"])
@transaction.atomic
def content(r, pk):
    p = role(r.user, "employer")
    require(p.adult)
    one(
        Membership.objects.select_for_update(),
        user=r.user,
        company_id=pk,
        owner=True,
        company__sandbox=p.sandbox,
    )
    # A location-only update must not overwrite edits made by another client.
    if isinstance(r.data, dict) and set(r.data) == {"locations"}:
        patch = CompanyContent(data=r.data, partial=True)
        patch.is_valid(raise_exception=True)
        data = patch.validated_data
    else:
        data = valid(CompanyContent, r).validated_data
    logo = None
    if data.get("logo"):
        logo = one(Asset.objects.select_for_update(), pk=data["logo"], owner=r.user,
                   state="ready", kind="logo", approved=True)
    company = one(Company.objects.select_for_update(), pk=pk)
    if "logo" in data:
        company.logo = logo
    if "description" in data:
        company.description = data["description"]
        company.benefits = list(dict.fromkeys(data["benefits"]))
    if "locations" in data:
        locations = {}
        for value in data["locations"]:
            locations.setdefault(value.casefold(), value)
        company.locations = list(locations.values())
        from .models import OfficeGrant
        # Removed offices immediately lose access. Existing broad grants remain.
        for grant in OfficeGrant.objects.filter(membership__company=company):
            if grant.city.casefold() not in locations:
                grant.delete()
    company.save(update_fields=["description", "benefits", "logo", "locations"])
    audit(r.user, "company.content", pk)
    return Response(Organization(company).data)
