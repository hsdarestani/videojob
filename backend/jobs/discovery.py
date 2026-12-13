from django.db.models import Q, Count, Case, When, IntegerField, F, Value
from django.db.models.functions import ACos, Cos, Sin, Radians, Least, Greatest
from django.utils.timezone import now
from rest_framework.exceptions import ValidationError
from .models import Job, Signal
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


def feed(p, params):
    q = available(p).exclude(application__candidate=p.user)
    signals = Signal.objects.filter(profile=p)
    mode = params.get("mode", "for-you")
    if mode == "saved":
        q = q.filter(id__in=signals.filter(kind="save").values("job"))
    else:
        q = q.exclude(id__in=signals.filter(kind="skip").values("job"))
    if mode == "following":
        q = q.filter(company__in=p.following.all())
    for k in ["country", "period", "currency", "employment", "city", "industry"]:
        if params.get(k):
            q = q.filter(**{k + "__iexact": params[k]})
    if params.get("q"):
        q = q.filter(title__icontains=params["q"])
    for k in ["remote", "shifts", "immediate"]:
        if params.get(k) == "true":
            q = q.filter(**{k: True})
    if params.get("benefit"):
        q = q.filter(benefits__icontains=params["benefit"])
    try:
        for k, key in [
            ("salary", "salary__gte"),
            ("experience", "experience__lte"),
            ("hours", "hours"),
        ]:
            if params.get(k):
                q = q.filter(**{key: int(params[k])})
        if params.get("radius") or mode == "nearby":
            lat, lon, radius = map(
                float, [params["lat"], params["lon"], params.get("radius", 30)]
            )
            if not (-90 <= lat <= 90 and -180 <= lon <= 180 and 0 < radius <= 2000):
                raise ValueError()
            from math import radians

            a, b = Radians("lat"), Radians("lon")
            c = Sin(a) * Sin(Value(radians(lat))) + Cos(a) * Cos(
                Value(radians(lat))
            ) * Cos(b - Value(radians(lon)))
            q = (
                q.exclude(lat=None)
                .annotate(
                    distance=6371 * ACos(Least(Value(1.0), Greatest(Value(-1.0), c)))
                )
                .filter(distance__lte=radius)
            )
        offset = max(0, int(params.get("offset", 0)))
    except (ValueError, KeyError, OverflowError):
        raise ValidationError("Invalid search filters")

    def points(test, n):
        return Case(When(test, then=n), default=0, output_field=IntegerField())

    score = (
        points(Q(salary__isnull=False), 1)
        + points(Q(employment=p.employment), 2)
        + points(Q(city__iexact=p.city), 3)
    )
    if p.profession:
        score += points(Q(title__icontains=p.profession), 6)
    q = (
        q.annotate(score=score, likes=Count("signal", filter=Q(signal__kind="like")))
        .select_related("company")
        .prefetch_related("videos")
    )
    rows = list(
        q.order_by("-likes" if mode == "trending" else "-score", "-publish", "-id")[
            offset : offset + 25
        ]
    )
    active = set(signals.filter(job__in=rows).values_list("job_id", "kind"))
    return [
        {
            **Vacancy(j).data,
            "liked": (j.pk, "like") in active,
            "saved": (j.pk, "save") in active,
            "likes": j.likes if j.public_likes else None,
        }
        for j in rows
    ]
