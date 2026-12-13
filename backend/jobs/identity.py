"""Mailbox ownership and recovery for controlled and public enrollment."""

import re
import smtplib
from time import time
from urllib.parse import urlsplit
from django.conf import settings
from django.contrib.auth import login
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from secrets import token_urlsafe
from django.core.cache import cache
from django.core.exceptions import ValidationError as Weak
from django.core.mail import send_mail
from django.core.validators import validate_email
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
    policy_version = s.CharField(max_length=30, required=False)


def public_policy():
    if (
        not settings.PUBLIC_ENROLLMENT
        or settings.DEV
        or settings.SANDBOX
        or settings.IDENTITY_ORIGIN != "https://videojob.smarbiz.sbs"
        or not settings.EMAIL_HOST
        or not re.fullmatch(r"[a-zA-Z0-9._-]{1,30}", settings.ENROLLMENT_POLICY_VERSION)
        or bool(settings.EMAIL_HOST_USER) != bool(settings.EMAIL_HOST_PASSWORD)
    ):
        return None
    try:
        validate_email(settings.DEFAULT_FROM_EMAIL)
        if settings.DEFAULT_FROM_EMAIL.lower().endswith(".invalid"):
            return None
        for value in (settings.ENROLLMENT_PRIVACY_URL, settings.ENROLLMENT_TERMS_URL):
            url = urlsplit(value)
            if (
                url.scheme != "https" or not url.hostname or url.username
                or not url.path or url.path == "/" or url.query or url.fragment
                or any(c.isspace() for c in value) or "\\" in value
            ):
                return None
    except (ValueError, Weak):
        return None
    return {
        "version": settings.ENROLLMENT_POLICY_VERSION,
        "privacy_url": settings.ENROLLMENT_PRIVACY_URL,
        "terms_url": settings.ENROLLMENT_TERMS_URL,
    }


def enabled():
    if settings.PUBLIC_ENROLLMENT:
        return bool(public_policy())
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


def eligible_recipient(email):
    return bool(email and (public_policy() or email in settings.IDENTITY_RECIPIENTS))


def deliver(email, purpose, language):
    if not enabled() or not eligible_recipient(email):
        return
    account = User.objects.filter(username=email).first()
    key = None
    if purpose == "verify":
        if account:
            return
        token = token_urlsafe(32)
        key = verification_key(token)
        cache.set(key, email, timeout=1800)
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
    try:
        send_mail(
            "VideoJob · " + label,
            f"{label}\n\n{url}\n\n{note}",
            settings.DEFAULT_FROM_EMAIL,
            [email],
        )
    except (OSError, smtplib.SMTPException):
        if key:
            cache.delete(key)
        # SMTP errors can contain recipient addresses or provider credentials.
        raise RuntimeError("VideoJob mailbox delivery failed") from None


@extend_schema(responses=dict)
@api_view(["GET"])
@permission_classes([AllowAny])
def options(r):
    active = enabled()
    data = {
        "email_links": active,
        "local_signup": settings.DEV and not settings.SANDBOX
        and not settings.PUBLIC_ENROLLMENT and not active,
    }
    if policy := public_policy():
        data["policy"] = policy
    return Response(data, headers={"Cache-Control": "no-store"})


@extend_schema(request=RequestLink, responses={202: dict})
@api_view(["POST"])
@permission_classes([AllowAny])
def request_link(r):
    SessionAuthentication().enforce_csrf(r)
    require(enabled())
    data = valid(RequestLink, r).validated_data
    email = data["email"].lower()
    key = salted_hmac("identity-limit", email, algorithm="sha256").hexdigest()
    if eligible_recipient(email) and cache.add(
        "link." + data["purpose"] + key, 1, timeout=60
    ):
        from .tasks import deliver_link, deliver_public_link

        if public_policy():
            # Cap outbound mail across source addresses. The first request
            # creates the minute's counter and later requests increment it.
            bucket = "identity-mail." + str(int(time()) // 60)
            cache.add(bucket, 0, timeout=120)
            if cache.incr(bucket) <= 20:
                pending = token_urlsafe(24)
                cache.set("pending-mail." + pending, email, timeout=300)
                deliver_public_link.delay(pending, data["purpose"], data["language"])
        else:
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
                if not eligible_recipient(email):
                    raise invalid()
                if not data["consent"] or not data.get("age") or not data.get("role"):
                    raise s.ValidationError("Consent, age and role required")
                policy = public_policy()
                if policy and (
                    data.get("policy_version") != policy["version"]
                    or (data["role"] == "employer" and data["age"] != "adult")
                ):
                    raise s.ValidationError("Review the current terms and check your age")
                user = User(username=email, email=email)
                validate_password(password, user)
                user.set_password(password)
                user.save(force_insert=True)
                Profile.objects.create(
                    user=user,
                    role=data["role"],
                    adult=data["age"] == "adult",
                    consent_version=policy["version"] if policy else "sandbox-1",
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
                    and eligible_recipient(user.email)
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
