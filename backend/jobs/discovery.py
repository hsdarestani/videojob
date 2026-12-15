from datetime import date, timedelta

from django.db.models import Q, Count, Case, When, IntegerField, F, Value, Prefetch, Window
from django.db.models.functions import ACos, Cos, Sin, Radians, Least, Greatest, RowNumber
from django.utils.timezone import now
from rest_framework.exceptions import ValidationError
from .models import Application, Asset, Job, Signal
from .occupations import pattern, related
from .serializers import Vacancy


def available(p):
    return (
        Job.objects.filter(
            company__sandbox=p.sandbox,
            company__approved=True,
            suspended=False,
            publish__lte=now(),
        )
        .filter(Q(expires__isnull=True) | Q(expires__gt=now()))
        .exclude(company__in=p.blocked.all())
    )


def trending_likes(p):
    # Shared 7-day window for both charts. Keep private counts out of rankings.
    return Signal.objects.filter(
        kind="like", created__gte=now() - timedelta(days=7), created__lte=now(),
        job__public_likes=True, profile__user__is_active=True,
        profile__role="candidate", profile__sandbox=p.sandbox,
    )


def popular_employers(p):
    eligible = available(p).exclude(application__candidate=p.user).exclude(
        id__in=Signal.objects.filter(profile=p, kind__in=("skip", "disinterest")).values("job")
    )
    return list(
        trending_likes(p).filter(job__in=eligible)
        .values(id_company=F("job__company_id"), name=F("job__company__name"))
        .annotate(fans=Count("profile", distinct=True))
        .order_by("-fans", "id_company")[:5]
    )


def industry_affinity(p):
    """Posterior mean of a Bernoulli preference with a symmetric Beta(1,1) prior.

    The update is private to one candidate. A new consent starts with a fresh
    prior. No pre-consent or other candidates' interactions enter the model.
    """
    from django.db.models import Exists, FloatField, OuterRef, Subquery
    from django.db.models.functions import Coalesce
    from .models import Choice

    latest = Choice.objects.filter(
        profile=p, purpose="learning", version=p.consent_version
    ).order_by("-pk").values("pk")[:1]
    enabled_since = Choice.objects.filter(
        pk=Subquery(latest), enabled=True
    ).values("created")
    # Keep one label per job. A skip overrides an earlier positive action.
    history = (
        Signal.objects.filter(
            profile=p, kind__in=("like", "save", "skip"), job__in=available(p),
            created__gte=Subquery(enabled_since),
            job__industry=OuterRef("industry"),
        )
        .filter(created__gte=now() - timedelta(days=30))
        .exclude(job__industry="")
        .values("job__industry")
        .annotate(
            total=Count("job", distinct=True),
            negatives=Count("job", filter=Q(kind="skip"), distinct=True),
        )
        .annotate(adjustment=3.0 * (F("total") - 2 * F("negatives")) / (F("total") + 2))
        .values("adjustment")[:1]
    )
    applications = (
        Application.objects.filter(
            candidate=p.user, job__in=available(p),
            job__industry=OuterRef("industry"), created__gte=enabled_since,
        )
        .filter(created__gte=now() - timedelta(days=30))
        .exclude(Q(job__industry="") | Q(status="withdrawn"))
    )
    return Coalesce(Subquery(history, output_field=FloatField()), Value(0.0)) + Case(
        When(Exists(applications), then=Value(0.5)), default=Value(0.0),
        output_field=FloatField(),
    )


def behaviour_affinity(p):
    """Independent bounded interest signals from the current consent window."""
    from django.db.models import Exists, OuterRef, Subquery, FloatField
    from .models import Choice

    grant = Choice.objects.filter(profile=p, purpose="learning", version=p.consent_version).order_by("-pk")
    since = Choice.objects.filter(pk=Subquery(grant.values("pk")[:1]), enabled=True).values("created")
    recent = Signal.objects.filter(
        profile=p, job__in=available(p), job__industry=OuterRef("industry"),
        created__gte=Subquery(since),
    ).filter(created__gte=now()-timedelta(days=30)).exclude(job__industry="")
    # Explicit negative feedback is stronger than merely passing a card.
    score = Value(0.0, output_field=FloatField())
    for kind, weight in (("like", .4), ("save", .5), ("view", .1),
                         ("watch", .3), ("watch_long", .4),
                         ("skip", -.4), ("disinterest", -1.2)):
        score += Case(When(Exists(recent.filter(kind=kind)), then=Value(weight)),
                      default=Value(0.0), output_field=FloatField())
    return score


def explanation(job, profile, cities):
    """Present visible profile matches without disclosing learned history."""
    prefs = profile.preferences
    title = job.title.casefold()
    profession = profile.profession.strip().casefold()
    reasons = []
    if profession and (profession in title or set(related(profession)).intersection(related(title))):
        reasons.append("occupation")
    if job.city.casefold() in cities:
        reasons.append("location")
    if (prefs.get("salary") is not None and job.salary is not None
            and prefs.get("period") == job.period and prefs.get("currency") == job.currency
            and job.salary >= prefs["salary"]):
        reasons.append("pay")
    if (prefs.get("hours") is not None and prefs["hours"] == job.hours) or (
        profile.employment and profile.employment == job.employment
    ):
        reasons.append("schedule")
    return reasons


def feed(p, params, *, digest_day=None):
    presentation = str(p.sandbox) == "a241e65f-d374-49d8-a157-8edc19612155"
    mode = params.get("mode", "for-you")
    showcase = presentation and params.get("presentation_showcase") == "1" and digest_day is None
    q = available(p)
    if not showcase:
        q = q.exclude(application__candidate=p.user)
    if presentation:
        clips = Asset.objects.filter(
            pk__in=("57956ad8-3ff1-5980-8106-3f3076f7c4d2", "4d522dda-12b0-571b-868c-ec19d4dbd2e2"),
            kind="job", state="ready", approved=True, owner__is_active=True,
            owner__profile__adult=True, owner__profile__sandbox=p.sandbox,
        )
        q = q.filter(pk__in=Job.objects.filter(videos__in=clips).values("pk"))
    signals = Signal.objects.filter(profile=p)
    if "job" in params:
        from rest_framework.serializers import IntegerField as JobId

        q = q.filter(
            pk=JobId(min_value=1, max_value=2**63 - 1).run_validation(params["job"])
        )
    if mode == "saved":
        saved = signals.filter(kind="save")
        if "folder" in params:
            saved = saved.filter(folder=params["folder"])
        q = q.filter(id__in=saved.values("job"))
    else:
        q = q.exclude(id__in=signals.filter(kind__in=("skip", "disinterest")).values("job"))
    if mode == "following":
        q = q.filter(company__in=p.following.all())
    radius_search = bool(params.get("radius")) or (
        mode == "nearby" and bool(params.get("lat") or params.get("lon"))
    )
    locations = Q()
    cities = [p.city, *p.preferences.get("cities", [])]
    for city in cities:
        if city:
            locations |= Q(city__iexact=city)
    if mode == "nearby" and not radius_search and not params.get("city"):
        # Never guess the user's location or widen an empty local search.
        q = q.filter(locations) if locations else q.none()
    for k in ["country", "period", "currency", "employment", "city", "industry"]:
        if params.get(k):
            q = q.filter(**{k + "__iexact": params[k]})
    if params.get("q"):
        q = q.filter(title__icontains=params["q"])
    for k in ["remote", "shifts", "immediate"]:
        if params.get(k) == "true":
            q = q.filter(**{k: True})
    if params.get("benefit"):
        # Match an entire tag, not a substring like "car" in "childcare".
        from django.db import connection
        from django.db.models.expressions import RawSQL
        from django.db.models import BooleanField

        source = (
            "jsonb_array_elements_text(jobs_job.benefits)"
            if connection.vendor == "postgresql"
            else "json_each(jobs_job.benefits)"
        )
        column = "tag" if connection.vendor == "postgresql" else "tag.value"
        q = q.filter(
            RawSQL(
                f"EXISTS (SELECT 1 FROM {source} AS tag WHERE LOWER({column}) = LOWER(%s))",
                [params["benefit"].strip()],
                output_field=BooleanField(),
            )
        )
    if params.get("salary"):
        # Never compare unlike gross amounts or infer a currency from geography.
        if params.get("period") not in {"hour", "month", "year"} or params.get(
            "currency"
        ) not in {"EUR", "CHF"}:
            return []
        if not params["salary"].isascii() or not params["salary"].isdigit():
            raise ValidationError("Invalid gross salary")
    try:
        for k, key in [
            ("salary", "salary__gte"),
            ("experience", "experience__lte"),
            ("hours", "hours"),
        ]:
            if params.get(k):
                q = q.filter(**{key: int(params[k])})
        if radius_search:
            lat, lon, radius = map(
                float, [params["lat"], params["lon"], params.get("radius") or 30]
            )
            if not (-90 <= lat <= 90 and -180 <= lon <= 180 and 0 < radius <= 2000):
                raise ValueError()
            from math import radians

            a, b = Radians("lat"), Radians("lon")
            c = Sin(a) * Sin(Value(radians(lat))) + Cos(a) * Cos(
                Value(radians(lat))
            ) * Cos(b - Value(radians(lon)))
            q = (
                q.exclude(lat=None).exclude(lon=None)
                .annotate(
                    distance=6371 * ACos(Least(Value(1.0), Greatest(Value(-1.0), c)))
                )
                .filter(distance__lte=radius + 1e-6)  # 1 mm roundoff at boundary
            )
        offset = max(0, int(params.get("offset", 0)))
    except (ValueError, KeyError, OverflowError):
        raise ValidationError("Invalid search filters")

    def points(test, n):
        return Case(When(test, then=n), default=0, output_field=IntegerField())

    score = points(Q(salary__isnull=False), 1)
    if p.employment:
        score += points(Q(employment=p.employment), 2)
    if locations:
        score += points(locations, 3)
    if radius_search:
        score += points(Q(distance__lte=10), 2) + points(Q(distance__lte=30), 1)
        commute = p.preferences.get("distance")
        if isinstance(commute, int) and commute > 0:
            score += points(Q(distance__lte=commute), 1)
    profession = p.profession.strip()
    if profession:
        equivalent = related(profession)
        direct = Q(title__icontains=profession)
        score += points(direct, 6)
        if equivalent:
            score += points(Q(title__iregex=pattern(equivalent)) & ~direct, 5)
    # Candidate-controlled, deterministic preferences. No identity fields,
    # inferred protected attributes, employer-side rejection or filtering.
    pref = p.preferences
    if pref.get("interests"):
        interests = Q()
        for term in pref["interests"]:
            interests |= Q(title__icontains=term) | Q(industry__iexact=term)
        score += points(interests, 3)
    for key, lookup in (("years", "experience__lte"), ("hours", "hours")):
        if key in pref:
            score += points(Q(**{lookup: pref[key]}), 2)
    skill_match = Q()
    for skill in pref.get("skills", [])[:12]:
        if isinstance(skill, str) and len(skill.strip()) >= 2:
            skill_match |= Q(description__icontains=skill.strip())
    if skill_match:
        score += points(skill_match, 2)
    preferred_start = pref.get("start")
    if isinstance(preferred_start, str) and p.availability in ("active", "open"):
        try:
            can_start_soon = date.fromisoformat(preferred_start) <= now().date() + timedelta(days=14)
        except ValueError:
            can_start_soon = False
        if can_start_soon:
            score += points(Q(immediate=True), 2)
    elif p.availability == "active":
        score += points(Q(immediate=True), 1)
    if {"salary", "period", "currency"} <= pref.keys():
        score += points(Q(salary__gte=pref["salary"], period=pref["period"],
                          currency=pref["currency"]), 2)
    if mode == "for-you":
        score += points(Q(company__in=p.following.all()), 1)
        # Bound posting signals so they cannot outrank profile fit by themselves.
        from django.db.models.functions import Length

        q = q.annotate(
            description_length=Length("description"),
            recent_public_likes=Count("signal", filter=Q(signal__in=trending_likes(p)), distinct=True),
        )
        score += points(Q(publish__gte=now() - timedelta(days=14)), 1)
        score += points(Q(description_length__gte=120) & ~Q(industry=""), 1)
        score += points(Q(public_likes=True, recent_public_likes__gte=3), 1)
    if p.adult and mode == "for-you" and digest_day is None:
        score += industry_affinity(p)
        score += behaviour_affinity(p)
    if digest_day is not None:
        # Only explicit positive signals on still-visible listings. No inferred
        # attributes, cross-candidate activity, or additional tracking.
        positive = signals.filter(
            kind__in=("like", "save"), job__in=available(p)
        ).exclude(job__industry="")
        score += points(Q(industry__in=positive.values("job__industry")), 2)
    q = (
        q.annotate(score=score, likes=Count("signal", filter=Q(signal__kind="like")))
        .select_related("company")
        .prefetch_related(Prefetch("videos", queryset=Asset.objects.select_related("owner__profile")))
    )
    order = [] if mode == "latest" else ["-score"]
    if mode == "for-you" and digest_day is None:
        # Show each employer's highest-ranked vacancy before repeat entries
        # with the same relevance. A better match keeps its position.
        q = q.annotate(employer_position=Window(
            expression=RowNumber(),
            partition_by=[F("company_id"), F("score")],
            order_by=[F("publish").desc(), F("pk").desc()],
        ))
        order.append("employer_position")
    if mode == "trending":
        q = q.annotate(
            recent=Count("signal", filter=Q(signal__in=trending_likes(p)))
        )
        order = ["-recent"]
    if mode == "nearby" and radius_search:
        order = ["distance", "-score"]
    limit = 25
    if digest_day is not None:
        # Rotate only equally relevant jobs daily. Re-check eligibility on
        # every request rather than retaining stale, private recommendations.
        from django.db.models import CharField
        from django.db.models.functions import Cast, Concat, MD5

        rotation = MD5(Concat(Value(digest_day.isoformat()), Cast("pk", CharField())))
        order = ["-score", rotation]
        limit = 3
    rows = list(q.order_by(*order, "-publish", "-id")[offset : offset + limit])
    if mode == "for-you" and digest_day is None and params.get("sponsor_labels") == "1":
        from .boosts import promote
        promote(rows, p, offset)
    active = {
        (j, k): folder
        for j, k, folder in signals.filter(job__in=rows).values_list(
            "job_id", "kind", "folder"
        )
    }
    preferred_cities = {city.casefold() for city in cities if city}
    existing = dict(Application.objects.filter(candidate=p.user, job__in=rows).values_list('job_id', 'pk')) if showcase else {}
    return [
        {
            **Vacancy(j).data,
            **({'presentation_application': existing[j.pk]} if j.pk in existing else {}),
            "sponsored": getattr(j, "sponsored", False),
            "liked": (j.pk, "like") in active,
            "saved": (j.pk, "save") in active,
            "folder": active.get((j.pk, "save"), ""),
            "likes": j.likes if j.public_likes else None,
            "match_reasons": explanation(j, p, preferred_cities) if mode == "for-you" and not digest_day else [],
        }
        for j in rows
    ]
