"""Mailbox ownership and recovery in an explicitly enrolled test environment."""

from urllib.parse import urlsplit
from django.conf import settings
from django.contrib.auth import login
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from secrets import token_urlsafe
from django.core.cache import cache
from django.core.exceptions import ValidationError as Weak
from django.core.mail import send_mail
from django.db import IntegrityError, transaction
from django.utils.crypto import salted_hmac
from drf_spectacular.utils import extend_schema
from rest_framework import serializers as s
from rest_framework.authentication import SessionAuthentication
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from .models import User, Profile, Device
from .views import require, valid, audit


def verification_key(token):
    return "enroll." + salted_hmac("enroll", token, algorithm="sha256").hexdigest()


class RequestLink(s.Serializer):
    email = s.EmailField(max_length=150)
    purpose = s.ChoiceField(choices=["verify", "reset"])
    language = s.ChoiceField(choices=["de", "en"], default="de")


class Complete(s.Serializer):
    token = s.CharField(max_length=1000)
    purpose = s.ChoiceField(choices=["verify", "reset"])
    password = s.CharField(trim_whitespace=False, max_length=128, write_only=True)
    age = s.ChoiceField(choices=["adult", "16-17"], required=False)
    role = s.ChoiceField(choices=["candidate", "employer"], required=False)
    consent = s.BooleanField(default=False)


def enabled():
    origin = urlsplit(settings.IDENTITY_ORIGIN)
    return bool(
        not settings.SANDBOX
        and settings.EMAIL_HOST
        and settings.IDENTITY_RECIPIENTS
        and origin.hostname
        and not (origin.path or origin.query or origin.fragment or origin.username)
        and (
            origin.scheme == "https"
            or (
                settings.DEV
                and origin.scheme == "http"
                and origin.hostname in ("localhost", "127.0.0.1")
            )
        )
    )


def deliver(email, purpose, language):
    if not enabled() or email not in settings.IDENTITY_RECIPIENTS:
        return
    account = User.objects.filter(username=email).first()
    if purpose == "verify":
        if account:
            return
        token = token_urlsafe(32)
        cache.set(verification_key(token), email, timeout=1800)
    else:
        if not (
            account
            and account.email == email
            and account.is_active
            and not account.is_staff
            and not account.is_superuser
            and account.has_usable_password()
            and Profile.objects.filter(user=account, sandbox=None).exists()
        ):
            return
        token = f"{account.pk}.{default_token_generator.make_token(account)}"
    url = f"{settings.IDENTITY_ORIGIN}/#{purpose}={token}"
    en = language == "en"
    label = (
        ("Complete registration" if en else "Registrierung abschließen")
        if purpose == "verify"
        else ("Reset password" if en else "Passwort zurücksetzen")
    )
    note = (
        "This link expires in 30 minutes. Ignore this email if you did not request it."
        if en
        else "Dieser Link gilt 30 Minuten. Falls du ihn nicht angefordert hast, ignoriere die E-Mail."
    )
    send_mail(
        "VideoJob · " + label,
        f"{label}\n\n{url}\n\n{note}",
        settings.DEFAULT_FROM_EMAIL,
        [email],
    )


@extend_schema(responses=dict)
@api_view(["GET"])
@permission_classes([AllowAny])
def options(r):
    return Response(
        {
            "email_links": enabled(),
            "local_signup": settings.DEV and not settings.SANDBOX and not enabled(),
        }
    )


@extend_schema(request=RequestLink, responses={202: dict})
@api_view(["POST"])
@permission_classes([AllowAny])
def request_link(r):
    SessionAuthentication().enforce_csrf(r)
    require(enabled())
    data = valid(RequestLink, r).validated_data
    email = data["email"].lower()
    key = salted_hmac("identity-limit", email, algorithm="sha256").hexdigest()
    if email in settings.IDENTITY_RECIPIENTS and cache.add(
        "link." + data["purpose"] + key, 1, timeout=60
    ):
        from .tasks import deliver_link

        # Queue identifiers only. No raw email or bearer link in task messages.
        deliver_link.delay(key, data["purpose"], data["language"])
    return Response({"accepted": True}, status=202)


def invalid():
    return s.ValidationError("Invalid or expired link")


@extend_schema(request=Complete, responses={204: None})
@api_view(["POST"])
@permission_classes([AllowAny])
def complete(r):
    SessionAuthentication().enforce_csrf(r)
    require(enabled())
    data = valid(Complete, r).validated_data
    password = data["password"]
    try:
        with transaction.atomic():
            if data["purpose"] == "verify":
                key = verification_key(data["token"])
                email = cache.get(key)
                if email not in settings.IDENTITY_RECIPIENTS:
                    raise invalid()
                if not data["consent"] or not data.get("age") or not data.get("role"):
                    raise s.ValidationError("Consent, age and role required")
                user = User(username=email, email=email)
                validate_password(password, user)
                user.set_password(password)
                user.save(force_insert=True)
                Profile.objects.create(
                    user=user,
                    role=data["role"],
                    adult=data["age"] == "adult",
                    consent_version="sandbox-1",
                )
                audit(user, "email.verified", user.pk)
                transaction.on_commit(lambda: cache.delete(key))
            else:
                pk, _, token = data["token"].partition(".")
                if (
                    not pk.isascii()
                    or not pk.isdigit()
                    or len(pk) > 10
                    or int(pk) > 2147483647
                ):
                    raise invalid()
                user = (
                    User.objects.select_for_update()
                    .filter(pk=pk, is_active=True, is_staff=False, is_superuser=False)
                    .first()
                )
                if not (
                    user
                    and user.email == user.username
                    and user.email in settings.IDENTITY_RECIPIENTS
                    and user.has_usable_password()
                    and Profile.objects.filter(user=user, sandbox=None).exists()
                    and default_token_generator.check_token(user, token)
                ):
                    raise invalid()
                validate_password(password, user)
                user.set_password(password)
                user.save(update_fields=["password"])
                Device.objects.filter(user=user).delete()
                audit(user, "password.reset", user.pk)
    except Weak as exc:
        raise s.ValidationError(exc.messages)
    except IntegrityError:
        raise invalid()
    if data["purpose"] == "verify":
        login(r, user)
    return Response(status=204)
