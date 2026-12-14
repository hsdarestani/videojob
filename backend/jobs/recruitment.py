from . import schema as doc
from drf_spectacular.utils import extend_schema

"""Recruiter discovery and independent interest. Anonymous cards never include free text."""

from django.db import transaction
from django.db.models import Case, IntegerField, Q, Value, When
from django.utils.timezone import now
from django.utils.crypto import salted_hmac, constant_time_compare
from rest_framework import serializers as s
from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError, NotFound
from .models import (
    Profile,
    Company,
    Invitation,
    Application,
    Shift,
    Reservation,
    Template,
    Ticket,
)
from .views import role, require, one, valid, audit, record
from .discovery import available
from .occupations import pattern, related


def audience(company):
    return Profile.objects.filter(
        sandbox=company.sandbox,
        role="candidate",
        adult=True,
        user__is_active=True,
        availability__in=["active", "open"],
        visibility__in=["visible", "anonymous"],
    ).exclude(blocked=company)


def recommendation(candidate, job):
    """Evidence only from the visible, intentionally disclosed profession.

    Anonymous cards are not inferred from hidden details. No numeric scores,
    autonomous ranking or rejection of real people.
    """
    if candidate.visibility != "visible":
        return []
    from .ats_bridge import tokens
    matches = sorted(set(tokens(candidate.profession)) & set(tokens(job.title + " " + job.description)))
    equivalent = related(candidate.profession)
    if equivalent and set(equivalent).intersection(related(job.title)):
        matches.insert(0, candidate.profession)
    return list(dict.fromkeys(matches))[:5]


def discovery_order(eligible, job):
    from .ats_bridge import tokens

    terms = tuple(dict.fromkeys([*related(job.title), *tokens(job.title)]))[:20]
    if not terms:
        return eligible.order_by("pk")
    role_fit = Q(visibility="visible", profession__iregex=pattern(terms))
    return eligible.annotate(
        occupational_fit=Case(When(role_fit, then=Value(1)), default=Value(0), output_field=IntegerField()),
    ).order_by("-occupational_fit", "pk")


def alias(p, c):
    return salted_hmac(
        "candidate-card", f"{c.pk}/{p.pk}", algorithm="sha256"
    ).hexdigest()


@extend_schema(request=doc.CandidateAlias, responses=dict)
@api_view(["GET", "POST"])
def candidates(r, pk):
    p = role(r.user, "employer")
    require(p.adult)
    from .offices import jobs_for
    job = one(jobs_for(r.user, available(p)), pk=pk)
    eligible = audience(job.company)
    # Cursor bound also limits the work needed to verify a company-specific alias.
    offset = s.IntegerField(min_value=0, max_value=1000000).run_validation(
        r.query_params.get("offset", 0)
    )
    rows = list(discovery_order(eligible, job)[offset : offset + 50])
    if r.method == "GET":
        from .federation import enabled
        from .models import IdentityCheck
        badges = set(IdentityCheck.objects.filter(
            profile__in=rows, state="verified"
        ).values_list("profile_id", flat=True)) if enabled() else set()
        requested = set(
            Invitation.objects.filter(
                job=job, candidate_id__in=[a.user_id for a in rows]
            ).values_list("candidate_id", flat=True)
        )
        return Response(
            [
                {
                    "alias": alias(a, job.company),
                    "availability": a.availability,
                    "recommendation": recommendation(a, job),
                    **({"verified_fixture": True} if a.visibility == "visible" and a.pk in badges else {}),
                    "requested": a.user_id in requested,
                    "profession": a.profession if a.visibility == "visible" else None,
                    "city": a.city if a.visibility == "visible" else None,
                }
                for a in rows
            ]
        )
    for a in rows:
        if constant_time_compare(alias(a, job.company), str(r.data.get("alias", ""))):
            with transaction.atomic():
                # Do not trust a cached card or an old grant at invite time.
                from .models import Membership

                one(
                    Membership.objects.select_for_update(),
                    company=job.company,
                    user=r.user,
                )
                require(jobs_for(r.user).filter(pk=job.pk).exists())
                current = one(
                    audience(job.company).select_for_update(of=("self",)), pk=a.pk
                )
                inv, created = Invitation.objects.get_or_create(
                    candidate_id=current.user_id, job=job
                )
                if created:
                    audit(r.user, "request", inv.pk)
            return Response({"requested": True}, 201 if created else 200)
    raise NotFound()


@extend_schema(responses=dict)
@api_view(["GET"])
def requests(r):
    p = role(r.user, "candidate")
    if not p.adult or p.availability not in ("active", "open") or p.visibility not in ("visible", "anonymous"):
        return Response([])
    q = Invitation.objects.filter(
        candidate=r.user, job__in=available(p), accepted=False
    ).exclude(job_id__in=Application.objects.filter(candidate=r.user).exclude(
        status__in=("submitted", "viewed", "review", "shortlist")
    ).values("job_id"))
    return Response(list(q.values("id", "job__title", "job__company__name", "created")))


@extend_schema(request=doc.Consent, responses=doc.Receipt)
@api_view(["POST"])
@transaction.atomic
def accept(r, pk):
    p = role(r.user, "candidate")
    require(p.adult and r.data.get("consent") is True)
    # Match the profile -> vacancy -> invitation lock order used by apply.
    p = one(Profile.objects.select_for_update(), pk=p.pk, role="candidate")
    require(p.adult)
    invitation = one(Invitation, candidate=r.user, pk=pk, job__in=available(p))
    job = one(available(p).select_for_update(of=("self",)), pk=invitation.job_id)
    inv = one(Invitation.objects.select_for_update(), pk=pk, candidate=r.user, job=job, accepted=False)
    require(audience(job.company).filter(pk=p.pk).exists())
    a, created = Application.objects.get_or_create(
        candidate=r.user,
        job=inv.job,
        defaults={
            "anonymous": True,
            "snapshot": {
                "email": r.user.email, "profession": p.profession, "city": p.city,
                "employment": p.employment,
                "preferences": {k: v for k, v in p.preferences.items()
                                if k not in ("instant", "interests", "distance", "relocate")},
            },
            "status": "match",
        },
    )
    if not created:
        require(a.status in ("submitted", "viewed", "review", "shortlist"))
        a.status = "match"
        a.save()
    inv.accepted = True
    inv.save()
    record(a, r.user)
    return Response({"id": a.pk, "status": a.status})


class ShiftForm(s.ModelSerializer):
    capacity = s.IntegerField(min_value=1, max_value=500)

    class Meta:
        model = Shift
        fields = ["id", "starts", "ends", "capacity", "direct"]

    def validate(self, d):
        if not now() < d["starts"] < d["ends"]:
            raise ValidationError("Invalid shift window")
        return d


@extend_schema(request=ShiftForm, responses=ShiftForm)
@api_view(["GET", "POST"])
def shifts(r, pk):
    p = r.user.profile
    j = one(available(p), pk=pk)
    if r.method == "GET":
        rows = list(j.shift_set.filter(starts__gt=now()).order_by("starts", "pk")[:100])
        own = {v.shift_id: v.confirmed for v in Reservation.objects.filter(
            shift__in=rows, candidate=r.user)}
        from django.db.models import Count
        counts = dict(Reservation.objects.filter(shift__in=rows, confirmed=True)
                      .values("shift_id").annotate(n=Count("pk")).values_list("shift_id", "n"))
        return Response([{**ShiftForm(slot).data, "reserved": slot.pk in own,
                          "confirmed": own.get(slot.pk, False),
                          "occupied": counts.get(slot.pk, 0)} for slot in rows])
    from .offices import jobs_for
    require(p.adult and p.role == "employer" and jobs_for(r.user).filter(pk=j.pk).exists())
    obj = valid(ShiftForm, r).save(job=j)
    audit(r.user, "shift.create", obj.pk)
    return Response(ShiftForm(obj).data, 201)


@extend_schema(responses=dict)
@api_view(["GET"])
def my_shifts(r):
    from .hiring import private
    p = role(r.user, "candidate")
    require(p.adult)
    # A closed listing must not strand an existing booking. Only return
    # previously booked times for the requester and redact unavailable jobs.
    rows = (Reservation.objects.filter(candidate=r.user, shift__starts__gt=now(),
            shift__job__company__sandbox=p.sandbox).select_related("shift__job__company")
            .order_by("shift__starts", "pk"))
    visible = set(available(p).filter(pk__in=rows.values("shift__job_id")).values_list("pk", flat=True))
    return private([dict(id=row.shift_id, starts=row.shift.starts, ends=row.shift.ends,
        confirmed=row.confirmed, job=row.shift.job.title if row.shift.job_id in visible else None,
        company=row.shift.job.company.name if row.shift.job_id in visible else None,
        city=row.shift.job.city if row.shift.job_id in visible else None) for row in rows])


@extend_schema(request=doc.Consent, responses=dict)
@api_view(["POST", "DELETE"])
@transaction.atomic
def reserve(r, pk):
    p = role(r.user, "candidate")
    p = Profile.objects.select_for_update().get(pk=p.pk)
    require(p.adult)
    if r.method == "DELETE":
        own = Reservation.objects.filter(candidate=r.user, shift_id=pk,
            shift__job__company__sandbox=p.sandbox, shift__starts__gt=now())
        if own.exists():
            one(Shift.objects.select_for_update(), pk=pk)
            if own.delete()[0]:
                audit(r.user, "shift.cancel", pk)
        return Response(status=204)
    slot = one(
        Shift.objects.select_for_update(), pk=pk, job__in=available(p), starts__gt=now()
    )
    require(r.data.get("consent") is True)
    old = slot.reservation_set.filter(candidate=r.user).first()
    if old:
        return Response({"confirmed": old.confirmed})
    if slot.direct:
        if slot.reservation_set.filter(confirmed=True).count() >= slot.capacity:
            return Response({"detail": "Full"}, 409)
        from .hiring import interview_overlap

        if interview_overlap(r.user.pk, slot.starts, slot.ends).exists():
            return Response({"detail": "Overlap"}, 409)
        if Reservation.objects.filter(
            candidate=r.user,
            confirmed=True,
            shift__starts__lt=slot.ends,
            shift__ends__gt=slot.starts,
        ).exists():
            return Response({"detail": "Overlap"}, 409)
    else:
        require(
            Application.objects.filter(candidate=r.user, job=slot.job, anonymous=False)
            .exclude(status__in=["rejected", "withdrawn", "closed"])
            .exists()
        )
    obj = Reservation.objects.create(
        candidate=r.user, shift=slot, confirmed=slot.direct
    )
    audit(r.user, "shift.reserve", pk)
    return Response({"confirmed": obj.confirmed}, 201)


class ShiftDecision(s.Serializer):
    reservation = s.IntegerField(min_value=1)
    action = s.ChoiceField(choices=["confirm", "decline"])
    consent = s.BooleanField()


@extend_schema(request=ShiftDecision, responses=dict)
@api_view(["GET", "POST"])
@transaction.atomic
def shift_requests(r, pk):
    p = role(r.user, "employer")
    require(p.adult)
    from .offices import jobs_for
    scope = Shift.objects.filter(job__in=jobs_for(r.user, available(p)),
                                 starts__gt=now())
    slot = one(scope, pk=pk)
    def eligible(query):
        return query.filter(candidate__is_active=True, candidate__profile__adult=True,
                            candidate__profile__sandbox=p.sandbox).exclude(
                                candidate__profile__blocked=slot.job.company)
    if r.method == "POST":
        data = valid(ShiftDecision, r).validated_data
        require(r.data.get("consent") is True)
        row = one(eligible(slot.reservation_set), pk=data["reservation"])
        one(Profile.objects.select_for_update(), user_id=row.candidate_id, adult=True)
        slot = one(scope.select_for_update(of=("self",)), pk=pk)
        from .models import Membership
        one(Membership, user=r.user, company=slot.job.company)
        require(jobs_for(r.user).filter(pk=slot.job_id).exists())
        row = one(eligible(slot.reservation_set).select_for_update(of=("self",)), pk=row.pk)
        if data["action"] == "decline":
            require(not row.confirmed)
            row.delete()
        elif not row.confirmed:
            require(not slot.direct and Application.objects.filter(candidate=row.candidate,
                job=slot.job, anonymous=False).exclude(status__in=["rejected","withdrawn","closed"]).exists())
            if slot.reservation_set.filter(confirmed=True).count() >= slot.capacity:
                return Response({"detail": "Full"}, 409)
            from .hiring import interview_overlap
            if interview_overlap(row.candidate_id, slot.starts, slot.ends).exists() or Reservation.objects.filter(
                candidate=row.candidate, confirmed=True, shift__starts__lt=slot.ends,
                shift__ends__gt=slot.starts).exists():
                return Response({"detail":"Overlap"}, 409)
            row.confirmed = True
            row.save(update_fields=["confirmed"])
        audit(r.user, "shift." + data["action"], pk)
    rows = list(eligible(slot.reservation_set).order_by("pk")[:500])
    from .hiring import private
    # Resolve all grants in one query. A direct booking alone never
    # authorizes sharing the applicant's profile or contact details.
    shared = {
        candidate_id: (pk, profession)
        for candidate_id, pk, profession in Application.objects.filter(
            candidate_id__in=[row.candidate_id for row in rows],
            job_id=slot.job_id, anonymous=False,
        ).exclude(status__in=["rejected", "withdrawn", "closed"]).values_list(
            "candidate_id", "pk", "snapshot__profession"
        )
    }
    return private([
        {"id": row.pk, "confirmed": row.confirmed, "created": row.created,
         "application": shared.get(row.candidate_id, (None, None))[0],
         "profession": shared.get(row.candidate_id, (None, None))[1]}
        for row in rows
    ])


class TemplateForm(s.ModelSerializer):
    class Meta:
        model = Template
        fields = ["id", "title", "text"]


@extend_schema(request=TemplateForm, responses=TemplateForm)
@api_view(["GET", "POST"])
@transaction.atomic
def templates(r, pk):
    from .ats import grant
    from .hiring import private

    p = role(r.user, "employer")
    require(p.adult)
    c = one(Company, pk=pk, membership__user=r.user, approved=True, sandbox=p.sandbox)
    grant(r.user, c)
    if r.method == "GET":
        return private(TemplateForm(c.template_set.order_by("pk"), many=True).data)
    row = valid(TemplateForm, r).save(company=c)
    audit(r.user, "ats.template.created", row.pk)
    return private(TemplateForm(row).data, 201)


class TicketForm(s.ModelSerializer):
    body = s.CharField(max_length=4000)

    class Meta:
        model = Ticket
        fields = ["id", "created", "subject", "body", "response", "resolved"]
        read_only_fields = ["response", "resolved"]


@extend_schema(request=TicketForm, responses=TicketForm)
@api_view(["GET", "POST"])
def support(r):
    if r.method == "GET":
        return Response(
            TicketForm(Ticket.objects.filter(author=r.user).order_by("-pk")[:100], many=True).data
        )
    return Response(TicketForm(valid(TicketForm, r).save(author=r.user)).data, 201)
