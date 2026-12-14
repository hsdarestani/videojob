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
from django.utils.timezone import now
from drf_spectacular.utils import extend_schema
from rest_framework import serializers as s
from rest_framework.authentication import SessionAuthentication
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from .models import User, Profile, Device, Audit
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
    language = s.ChoiceField(choices=["de", "en"], default="de")


class PolicyAcceptance(s.Serializer):
    policy_version = s.CharField(max_length=30)
    language = s.ChoiceField(choices=["de", "en"], default="de")
    consent = s.BooleanField()


def public_policy():
    if (
        not settings.PUBLIC_ENROLLMENT
        or settings.DEV
        or settings.SANDBOX
        or settings.IDENTITY_ORIGIN != "https://videojob.smarbiz.sbs"
        or not settings.EMAIL_HOST
        or not re.fullmatch(r"[a-zA-Z0-9._-]{1,30}", settings.ENROLLMENT_POLICY_VERSION)
        or settings.LEGAL_APPROVED_VERSION != settings.ENROLLMENT_POLICY_VERSION
        or not settings.EMAIL_SENDER_VERIFIED
        or not settings.EMAIL_HOST_USER
        or not settings.EMAIL_HOST_PASSWORD
        or settings.EMAIL_USE_TLS == settings.EMAIL_USE_SSL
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


def record_policy_acceptance(profile, policy, language):
    if profile.consent_version != policy["version"]:
        profile.consent_version = policy["version"]
        profile.save(update_fields=["consent_version"])
    for action in ("terms.accepted", "privacy.acknowledged"):
        Audit.objects.create(actor=profile.user, action=action, reference=policy["version"], reason=language)


def application_mail_ready(status):
    return status in {
        "submitted", "match", "interview_requested", "interview_scheduled",
        "offer", "contract_received", "hired", "rejected",
    } and bool(public_policy())


@transaction.atomic
def send_application_notice(event):
    from .accounts import current

    if not application_mail_ready(event.status):
        return
    profile = Profile.objects.select_for_update(of=("self",)).select_related("user").filter(
        user=event.application.candidate, user__is_active=True, role="candidate",
        adult=True, sandbox=None,
    ).first()
    if not profile or not current(profile, "application_mail"):
        return
    user = profile.user
    if user.username != user.email or not Audit.objects.filter(actor=user, action="email.verified").exists():
        return
    event_key = f"application-mail.event.{event.pk}"
    if cache.get(event_key) or not cache.add(f"application-mail.user.{user.pk}", 1, timeout=900):
        return
    if not cache.add(event_key, 1, timeout=86400):
        return
    language = Audit.objects.filter(actor=user, action="terms.accepted").order_by("-pk").values_list("reason", flat=True).first()
    if language == "en":
        subject = "VideoJob · Application update"
        message = "You have an update in your VideoJob applications. Sign in to view it."
    else:
        subject = "VideoJob · Neuigkeiten zur Bewerbung"
        message = "Es gibt Neuigkeiten zu deinen Bewerbungen. Melde dich bei VideoJob an, um sie anzusehen."
    mail_or_fail(subject, f"{message}\n\n{settings.IDENTITY_ORIGIN}/", user.email, notice=True)


def reserve_resend_capacity(*, notice=False):
    """Best-effort local ceilings below the provider's free-plan quotas.

    Send attempts (including ambiguous SMTP failures) count conservatively. The
    shared cache's atomic increments prevent concurrent workers oversending.
    The provider remains the final quota authority if the cache is restarted.
    Optional notices use at most 20 daily attempts, leaving capacity for links.
    """
    if settings.EMAIL_HOST.lower().rstrip(".") != "smtp.resend.com":
        return True
    day = now().date()
    counters = [
        (f"mail-budget.daily.{day.isoformat()}", 90, 172800),
        (f"mail-budget.monthly.{day:%Y-%m}", 2700, 35 * 86400),
    ]
    if notice:
        counters.insert(0, (f"mail-budget.notice.{day.isoformat()}", 20, 172800))
    for key, limit, ttl in counters:
        cache.add(key, 0, timeout=ttl)
        if cache.incr(key) > limit:
            return False
    return True


def mail_or_fail(subject, message, email, *, notice=False):
    if not reserve_resend_capacity(notice=notice):
        return False
    try:
        if send_mail(subject, message, settings.DEFAULT_FROM_EMAIL, [email]) != 1:
            raise RuntimeError("VideoJob mailbox delivery failed")
        return True
    except (OSError, smtplib.SMTPException):
        # SMTP errors can contain recipient addresses or provider credentials.
        raise RuntimeError("VideoJob mailbox delivery failed") from None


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
        sent = mail_or_fail("VideoJob · " + label, f"{label}\n\n{url}\n\n{note}", email)
        if not sent and key:
            cache.delete(key)
    except RuntimeError:
        if key:
            cache.delete(key)
        raise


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
    if settings.LEGAL_APPROVED_VERSION and settings.LEGAL_APPROVED_VERSION == settings.ENROLLMENT_POLICY_VERSION:
        data["approved_legal_version"] = settings.LEGAL_APPROVED_VERSION
    return Response(data, headers={"Cache-Control": "no-store"})


@extend_schema(request=PolicyAcceptance, responses={204: None})
@api_view(["POST"])
@transaction.atomic
def accept_policy(r):
    policy = public_policy()
    require(policy and not r.user.is_staff)
    data = valid(PolicyAcceptance, r).validated_data
    if not data["consent"] or data["policy_version"] != policy["version"]:
        raise s.ValidationError("Review and accept the current terms")
    profile = Profile.objects.select_for_update().get(user=r.user)
    require(profile.sandbox is None)
    if profile.consent_version != policy["version"]:
        record_policy_acceptance(profile, policy, data["language"])
    return Response(status=204)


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
                profile = Profile.objects.create(
                    user=user,
                    role=data["role"],
                    adult=data["age"] == "adult",
                    consent_version=policy["version"] if policy else "sandbox-1",
                )
                if policy:
                    record_policy_acceptance(profile, policy, data["language"])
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
