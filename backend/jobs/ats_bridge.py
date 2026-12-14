"""Private local review suggestions and isolated synthetic ATS connector."""

import math
import re
from collections import Counter
from typing import Protocol

from django.conf import settings
from django.db import transaction
from django.utils.crypto import salted_hmac
from drf_spectacular.utils import extend_schema
from rest_framework import serializers as s
from rest_framework.decorators import api_view

from .ats import grant
from .hiring import INACTIVE, private
from .models import Company, SandboxCandidate, SandboxConnection, SandboxSubmission
from .views import audit, one, permitted, require, role, valid

# Deliberately narrow demonstration vocabulary. Discard all other terms before
# fitting the local retrieval model. No free-form output, penalties or scores.
TERMS = frozenset("""
design designer grafikdesign ux ui figma photoshop illustrator animation motion
marketing sales vertrieb excel buchhaltung accounting support service gastronomie
barista koch pflege recruiting logistik lager produktion management projektleitung
python java typescript react javascript django linux sql software developer
entwickler entwicklung data cloud docker kubernetes video editing redaktion
""".split())


def tokens(text):
    return Counter(t for t in re.findall(r"\w+", text.casefold()) if t in TERMS)


def evidence(app):
    """Retrieve supporting terms by TF-IDF across the title and description."""
    fields = [tokens(app.job.title), tokens(app.job.description)]
    snapshot = app.snapshot
    query = tokens(snapshot.get("profession", ""))
    for skill in snapshot.get("preferences", {}).get("skills", []):
        query.update(tokens(skill))
    weights = {}
    for term in query:
        df = sum(term in row for row in fields)
        if df:
            weights[term] = sum(row[term] for row in fields) * (1 + math.log(3 / (1 + df)))
    return sorted(weights, key=lambda t: (-weights[t], t))[:5]


class Connector(Protocol):
    def upsert(self, *, reference: str, application_id: int, status: str) -> int: ...


class SyntheticReceiver:
    def __init__(self, connection):
        self.connection = connection

    def upsert(self, *, reference, application_id, status):
        candidate, _ = SandboxCandidate.objects.get_or_create(
            connection=self.connection, reference=reference
        )
        receipt, _ = SandboxSubmission.objects.update_or_create(
            application_id=application_id, defaults={"candidate": candidate, "status": status}
        )
        return receipt.pk


def deliver(connector: Connector, app):
    reference = salted_hmac(
        "ats.candidate.v1", f"{app.job.company_id}:{app.candidate_id}", algorithm="sha256"
    ).hexdigest()
    return connector.upsert(reference=reference, application_id=app.pk, status=app.status)


class ConnectForm(s.Serializer):
    action = s.ChoiceField(choices=["connect", "disconnect"])


def sandbox(p):
    return (settings.DEV and not settings.SANDBOX) or bool(settings.SANDBOX and p.sandbox)


@extend_schema(request=ConnectForm, responses=dict)
@api_view(["GET", "POST"])
@transaction.atomic
def connector(r, pk):
    p = role(r.user, "employer")
    require(p.adult and sandbox(p))
    company = one(
        Company.objects.select_for_update(of=("self",)), approved=True, pk=pk,
        sandbox=p.sandbox, membership__user=r.user,
    )
    require(grant(r.user, company).owner)
    rows = SandboxConnection.objects.filter(company=company)
    if r.method == "POST":
        action = valid(ConnectForm, r).validated_data["action"]
        if action == "connect":
            SandboxConnection.objects.get_or_create(company=company)
        else:
            rows.delete()
        audit(r.user, "ats." + action, pk)
    return private({"connected": rows.exists()})


class ConfirmSync(s.Serializer):
    confirm = s.BooleanField()


@extend_schema(request=ConfirmSync, responses=dict)
@api_view(["GET", "POST"])
@transaction.atomic
def review(r, pk):
    p = role(r.user, "employer")
    require(p.adult)
    app = one(
        permitted(r.user).select_for_update(of=("self",)).filter(
            candidate__is_active=True, candidate__profile__adult=True,
            candidate__profile__sandbox=p.sandbox, job__company__sandbox=p.sandbox,
            anonymous=False,
        ).exclude(status__in=INACTIVE), pk=pk,
    )
    owner = grant(r.user, app.job.company).owner
    if not sandbox(p):
        # Named, active application is already shared for recruitment.
        # Do not transfer it to a provider or make a hiring decision.
        require(r.method == "GET")
        audit(r.user, "ats.advice", pk)
        return private({"available": True, "terms": evidence(app), "model": "local-tfidf-v1",
                        "owner": owner, "connected": False, "receipt": None,
                        "current": False, "fixture": False})
    connection = SandboxConnection.objects.select_for_update().filter(
        company=app.job.company
    ).first()
    if r.method == "POST":
        require(owner and valid(ConfirmSync, r).validated_data["confirm"])
        if not connection:
            return private({"detail": "Connection disabled"}, 409)
        try:
            deliver(SyntheticReceiver(connection), app)
        except TimeoutError:
            audit(r.user, "ats.timeout", pk)
            return private({"detail": "Retry sync"}, 503)
        audit(r.user, "ats.sync", pk)
    last = SandboxSubmission.objects.filter(
        application=app, candidate__connection=connection
    ).first() if owner and connection else None
    audit(r.user, "ats.advice", pk)
    return private(dict(
        available=True, terms=evidence(app), model="local-tfidf-v1", owner=owner, fixture=True,
        connected=bool(connection), receipt=last.pk if last else None,
        current=bool(last and last.status == app.status),
    ))
