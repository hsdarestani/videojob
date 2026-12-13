"""Isolated test issuer for pre-enrolled adults. No email-based account linking."""
from secrets import token_urlsafe

from django.conf import settings
from django.contrib.auth import login
from django.core import signing
from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.utils.crypto import salted_hmac
from drf_spectacular.utils import extend_schema
from rest_framework import serializers as s
from rest_framework.authentication import SessionAuthentication
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .models import IdentityCheck, Profile, ProviderLink, User
from .views import require, audit


def enabled():
    return settings.DEV and not settings.SANDBOX and len(settings.IDENTITY_FIXTURE_KEY) >= 32


def issuer():
    require(enabled())
    return signing.TimestampSigner(
        key=settings.IDENTITY_FIXTURE_KEY, fallback_keys=[], salt="vj.fixture.v1"
    )


def verified_subject(proof, challenge, provider):
    try:
        claims = issuer().unsign_object(proof, max_age=180)
    except (signing.BadSignature, ValueError):
        raise s.ValidationError("Invalid or expired test proof")
    require(claims["challenge"] == challenge and claims["provider"] == provider)
    return salted_hmac("vj.fixture.sub", claims["sub"], algorithm="sha256").hexdigest()


def eligible():
    return User.objects.filter(
        is_active=True, is_staff=False, is_superuser=False,
        profile__adult=True, profile__sandbox=None, profile__role="candidate",
    )


@extend_schema(request=dict, responses=dict)
@api_view(["GET", "POST"])
@permission_classes([AllowAny])
@transaction.atomic
def federation(r):
    require(enabled() and r.auth is None)
    uid = r.user.pk
    if uid:
        require(eligible().select_for_update(of=("self",)).filter(pk=uid).exists())
    if r.method == "POST":
        SessionAuthentication().enforce_csrf(r)
        action = r.data.get("action")
        if action in ("request", "withdraw"):
            require(uid and r.data.get("consent") is True)
            check, _ = IdentityCheck.objects.select_for_update().get_or_create(profile=r.user.profile)
            if action == "request":
                require(check.state != "verified")
            check.state = "pending" if action == "request" else "revoked"
            check.save()
            audit(r.user, "identity." + action, check.pk)
        else:
            provider = s.ChoiceField(choices=["apple", "google"]).run_validation(r.data.get("provider"))
            links = ProviderLink.objects.filter(provider=provider)
            if uid:
                password = s.CharField(max_length=128, trim_whitespace=False).run_validation(r.data.get("password"))
                require(r.user.check_password(password))
            if action == "unlink":
                require(uid)
                links.filter(user_id=uid).delete()
                audit(r.user, provider + ".unlinked", uid)
            elif action == "start":
                challenge = token_urlsafe(32)
                r.session["fixture"] = [challenge, provider, uid]
                cache.set("fixture." + challenge, True, 180)
                return Response({"challenge": challenge})
            elif action == "finish":
                challenge, expected, owner = r.session.get("fixture", [None]*3)
                require(challenge and expected == provider and uid == owner)
                proof = s.CharField(max_length=2048).run_validation(r.data.get("proof"))
                digest = verified_subject(proof, challenge, provider)
                require(cache.delete("fixture." + challenge))
                del r.session["fixture"]
                if uid:
                    try:
                        links.create(user=r.user, provider=provider, subject_digest=digest)
                    except IntegrityError:
                        raise s.ValidationError("Unavailable link")
                    audit(r.user, provider + ".linked", uid)
                else:
                    user = eligible().select_for_update(of=("self",)).filter(
                        providerlink__provider=provider, providerlink__subject_digest=digest
                    ).first()
                    require(user and user.has_usable_password())
                    login(r, user)
                    audit(user, provider + ".login", user.pk)
                    return Response({"signed_in": True})
            else:
                raise s.ValidationError("Invalid action")
    return Response({
        "linked": list(ProviderLink.objects.filter(user_id=uid).values_list("provider", flat=True)),
        "state": IdentityCheck.objects.filter(profile__user_id=uid).values_list("state", flat=True).first(),
    })
