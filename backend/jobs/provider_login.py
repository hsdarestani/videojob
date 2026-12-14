"""Authorization-code sign-in, using verified provider subjects for linked accounts."""

import base64
import hashlib
import json
import os
import re
import time
from secrets import token_urlsafe
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

import jwt
from django.conf import settings
from django.contrib.auth import login
from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.http import HttpResponseRedirect
from django.utils.crypto import constant_time_compare, salted_hmac
from drf_spectacular.utils import extend_schema
from rest_framework import serializers as s
from rest_framework import status
from rest_framework.authentication import SessionAuthentication
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny

from .auth import digest
from .hiring import private
from .models import Device, ProviderLink, User
from .store_review import REVIEW_ACCOUNTS
from .views import audit, require, valid


PROVIDERS = {
    "google": (
        "https://accounts.google.com",
        "https://accounts.google.com/o/oauth2/v2/auth",
        "https://oauth2.googleapis.com/token",
        "https://www.googleapis.com/oauth2/v3/certs",
        ("ID", "SECRET"),
    ),
    "apple": (
        "https://appleid.apple.com",
        "https://appleid.apple.com/auth/authorize",
        "https://appleid.apple.com/auth/token",
        "https://appleid.apple.com/auth/keys",
        ("ID", "TEAM", "KEY_ID", "PRIVATE_KEY_B64"),
    ),
}
TOKEN = r"\A[A-Za-z0-9_-]{43}\Z"


def configuration(provider):
    origin = urlsplit(settings.IDENTITY_ORIGIN)
    if settings.SANDBOX or origin.scheme != "https" or not origin.hostname or origin.path:
        return None
    names = PROVIDERS[provider][-1]
    values = tuple(os.getenv("VJ_LOGIN_" + provider.upper() + "_" + name, "") for name in names)
    return values if all(values) else None


def redirect_uri(provider):
    return settings.IDENTITY_ORIGIN + f"/api/identity/providers/{provider}/callback/"


def eligible():
    return User.objects.filter(
        is_active=True, is_staff=False, is_superuser=False,
        profile__adult=True, profile__sandbox=None,
    ).exclude(username__in=REVIEW_ACCOUNTS.values())


def client_secret(provider, config):
    if provider == "google":
        return config[1]
    client_id, team_id, key_id, pem = config
    current = int(time.time())
    return jwt.encode(
        {"iss": team_id, "iat": current, "exp": current + 300,
         "aud": "https://appleid.apple.com", "sub": client_id},
        base64.b64decode(pem, validate=True), algorithm="ES256", headers={"kid": key_id},
    )


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def provider_json(url, *, form=None):
    body = urlencode(form).encode("ascii") if form is not None else None
    headers = {"Accept": "application/json"}
    if body is not None:
        headers["Content-Type"] = "application/x-www-form-urlencoded"
    with build_opener(NoRedirect()).open(Request(url, data=body, headers=headers), timeout=6) as response:
        raw = response.read(64 * 1024 + 1)
    if len(raw) > 64 * 1024:
        raise ValueError("Provider response exceeds limit")
    return json.loads(raw)


def signature_key(url, kid):
    cache_key = "vj.oauth.keys:" + url
    keys = cache.get(cache_key)
    for refresh in (False, True):
        if not keys or refresh:
            keys = provider_json(url)["keys"]
            cache.set(cache_key, keys, 3600)
        match = [key for key in keys if key.get("kid") == kid and key.get("kty") == "RSA"]
        if len(match) == 1:
            return jwt.PyJWK.from_dict(match[0], algorithm="RS256").key
    raise ValueError("Unknown signing key")


def subject(provider, code, flow, config):
    issuer, _, token_url, jwks_url, _ = PROVIDERS[provider]
    form = {
        "grant_type": "authorization_code", "code": code, "redirect_uri": redirect_uri(provider),
        "client_id": config[0], "client_secret": client_secret(provider, config),
    }
    if provider == "google":
        form["code_verifier"] = flow["pkce"]
    response = provider_json(token_url, form=form)
    token = response["id_token"]
    key_id = jwt.get_unverified_header(token)["kid"]
    if not isinstance(key_id, str) or not 1 <= len(key_id) <= 128:
        raise ValueError("Invalid signing key ID")
    claims = jwt.decode(
        token, signature_key(jwks_url, key_id), algorithms=["RS256"], audience=config[0],
        issuer=(issuer, "accounts.google.com") if provider == "google" else issuer,
        options={"require": ["exp", "iat", "iss", "aud", "sub", "nonce"], "strict_aud": True}, leeway=30,
    )
    if claims["nonce"] != flow["nonce"] or claims.get("azp", config[0]) != config[0] or not claims["sub"]:
        raise ValueError("Provider session mismatch")
    return salted_hmac("vj.live.provider." + provider, claims["sub"], algorithm="sha256").hexdigest()


class Start(s.Serializer):
    provider = s.ChoiceField(choices=list(PROVIDERS))
    binding = s.RegexField(r"\A[a-f0-9]{64}\Z")
    device = s.BooleanField(default=False)
    password = s.CharField(required=False, max_length=128, trim_whitespace=False, write_only=True)


@extend_schema(request=Start, responses=dict)
@api_view(["GET", "POST"])
@permission_classes([AllowAny])
def start(r):
    if r.method == "GET":
        return private({
            "providers": [name for name in PROVIDERS if configuration(name)],
            "linked": list(ProviderLink.objects.filter(user_id=r.user.pk).values_list("provider", flat=True)),
        })
    if not r.auth:
        SessionAuthentication().enforce_csrf(r)
    data = valid(Start, r).validated_data
    provider = data["provider"]
    config = configuration(provider)
    require(config and (not r.auth or data["device"]))
    uid = r.user.pk
    if uid:
        require(eligible().filter(pk=uid).exists() and r.user.check_password(data.get("password", "")))
    state, nonce, pkce = (token_urlsafe(32) for _ in range(3))
    cache.set("vj.oauth.start:" + state, {
        "provider": provider, "nonce": nonce, "pkce": pkce, "binding": data["binding"],
        "user": uid, "device": data["device"],
    }, 300)
    params = dict(client_id=config[0], redirect_uri=redirect_uri(provider),
                  response_type="code", state=state, nonce=nonce)
    if provider == "google":
        challenge = base64.urlsafe_b64encode(hashlib.sha256(pkce.encode()).digest()).decode().rstrip("=")
        params.update(scope="openid", code_challenge=challenge, code_challenge_method="S256", prompt="select_account")
    else:
        params["response_mode"] = "form_post"
    return private({"url": PROVIDERS[provider][1] + "?" + urlencode(params)})


class ReturnToClient(HttpResponseRedirect):
    allowed_schemes = ["https", "videojob"]


@extend_schema(request=dict, responses={302: None})
@api_view(["GET", "POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def callback(r, provider):
    require(provider in PROVIDERS and (r.method == "POST") == (provider == "apple"))
    config = configuration(provider)
    raw = r.data if r.method == "POST" else r.query_params
    state = raw.get("state", "")
    require(config and isinstance(state, str) and re.fullmatch(TOKEN, state))
    key = "vj.oauth.start:" + state
    flow = cache.get(key)
    require(flow and flow["provider"] == provider and cache.delete(key))
    code = raw.get("code", "")
    result = "cancelled"
    if isinstance(code, str) and 0 < len(code) <= 2048 and not raw.get("error"):
        try:
            verified = subject(provider, code, flow, config)
        except (OSError, ValueError, TypeError, KeyError, jwt.PyJWTError):
            result = "failed"
        else:
            result = token_urlsafe(32)
            cache.set("vj.oauth.finish:" + result, {**flow, "subject": verified}, 120)
    target = ("videojob://oauth?federation=" if flow["device"]
              else settings.IDENTITY_ORIGIN + "/#federation=") + result
    return ReturnToClient(target, headers={"Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer"})


class Finish(s.Serializer):
    code = s.RegexField(TOKEN)
    verifier = s.RegexField(r"\A[A-Za-z0-9_-]{32,100}\Z")


@extend_schema(request=Finish, responses=dict)
@api_view(["POST"])
@permission_classes([AllowAny])
@transaction.atomic
def finish(r):
    if not r.auth:
        SessionAuthentication().enforce_csrf(r)
    data = valid(Finish, r).validated_data
    key = "vj.oauth.finish:" + data["code"]
    flow = cache.get(key)
    require(flow and configuration(flow["provider"]) and flow["user"] == r.user.pk
            and constant_time_compare(flow["binding"], digest(data["verifier"].encode("ascii")))
            and cache.delete(key))
    provider, verified = flow["provider"], flow["subject"]
    users = eligible().select_for_update(of=("self",))
    if flow["user"]:
        user = users.filter(pk=flow["user"]).first()
        require(user and user.has_usable_password())
        try:
            with transaction.atomic():
                ProviderLink.objects.get_or_create(user=user, provider=provider, subject_digest=verified)
        except IntegrityError:
            raise ValidationError("This provider account is already linked. Disconnect it first.")
        audit(user, provider + ".linked", user.pk)
        return private({"linked": True})

    user = users.filter(providerlink__provider=provider, providerlink__subject_digest=verified).first()
    require(user and user.has_usable_password())
    audit(user, provider + ".login", user.pk)
    if flow["device"]:
        token = token_urlsafe(40)
        Device.objects.create(user=user, digest=digest(token.encode("ascii")))
        return private({"token": token})
    login(r, user)
    return private({"signed_in": True})


class Unlink(s.Serializer):
    provider = s.ChoiceField(choices=list(PROVIDERS))
    password = s.CharField(max_length=128, trim_whitespace=False, write_only=True)


@extend_schema(request=Unlink, responses={204: None})
@api_view(["POST"])
@transaction.atomic
def unlink(r):
    data = valid(Unlink, r).validated_data
    user = eligible().select_for_update(of=("self",)).filter(pk=r.user.pk).first()
    require(user and user.check_password(data["password"]))
    ProviderLink.objects.filter(user=user, provider=data["provider"]).delete()
    audit(user, data["provider"] + ".unlinked", user.pk)
    return private(None, status=status.HTTP_204_NO_CONTENT)
