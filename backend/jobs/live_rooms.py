"""Short-lived, VideoJob-owned signaling for moderated WebRTC broadcasts."""

import base64
import hashlib
import hmac
import os
import re
from importlib import import_module
from secrets import token_urlsafe
from types import SimpleNamespace

from django.conf import settings
from django.contrib.auth import get_user
from django.core.cache import cache
from django.db import transaction
from django.utils.timezone import now
from drf_spectacular.utils import extend_schema
from rest_framework import serializers as s
from rest_framework.decorators import api_view, authentication_classes, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.throttling import SimpleRateThrottle

from .auth import digest
from .community import programme, visible
from .hiring import private
from .models import Attendance, Device, Profile
from .views import audit, one, require, valid


VIEWERS = 8
PULSE_TIMEOUT = 15
SIGNAL_TIMEOUT = 30
LIVE_TOKEN = r"Live ([A-Za-z0-9_-]{43})"


class LiveRoomThrottle(SimpleRateThrottle):
    scope = "live_room"
    rate = "44/min"

    def get_cache_key(self, request, view):
        authorization = request.headers.get("Authorization", "")
        match = re.fullmatch(LIVE_TOKEN, authorization)
        if match:
            ref = digest(match[1].encode("ascii"))
            if cache.get("vj.live.ticket:" + ref):
                return self.cache_format % {"scope": self.scope, "ident": ref}
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


def admitted(profile, pk, *, lock=False):
    q = programme(profile).filter(kind="live", published=True, starts__lte=now(), ends__gt=now())
    if lock:
        q = q.select_for_update(of=("self",))
    event = one(q, pk=pk)
    if event.fair_id:
        require(event.fair.published and event.fair.ends > now() and visible(profile).filter(pk=event.fair.company_id).exists())
    if profile.role != "employer":
        require(viewers(event).filter(candidate=profile).exists())
    return event


def viewers(event):
    rows = Attendance.objects.filter(
        event=event, banned=False, candidate__adult=True, candidate__role="candidate",
        candidate__user__is_active=True, candidate__sandbox=event.company.sandbox,
    ).exclude(candidate__blocked=event.company)
    if event.fair_id:
        rows = rows.filter(candidate__attendance__event_id=event.fair_id, candidate__attendance__banned=False)
        rows = rows.exclude(candidate__blocked=event.fair.company)
    return rows


def ice_configuration(pk):
    urls = [
        value for value in os.getenv("VJ_LIVE_ICE_URLS", "").split()
        if re.fullmatch(r"(?:stun|stuns|turn|turns):[A-Za-z0-9.\[\]:_-]+(?:\?transport=(?:tcp|udp))?", value)
    ][:8]
    stun = [url for url in urls if url.startswith(("stun:", "stuns:"))]
    result = [{"urls": stun}] if stun else []
    relay = [url for url in urls if url.startswith(("turn:", "turns:"))]
    key = os.getenv("VJ_LIVE_TURN_SECRET", "")
    if relay and len(key) >= 32:
        username = f"{int(now().timestamp()) + 7200}:videojob-{pk}"
        signature = hmac.new(key.encode(), username.encode(), hashlib.sha1).digest()
        result.append({"urls": relay, "username": username, "credential": base64.b64encode(signature).decode("ascii")})
    return result


@extend_schema(request=dict, responses=dict)
@api_view(["POST"])
def ticket(r, pk):
    require(not settings.SANDBOX and r.data.get("consent") is True)
    profile = one(Profile, user=r.user, adult=True, sandbox=None)
    event = admitted(profile, pk)
    token = token_urlsafe(32)
    ref = digest(token.encode("ascii"))
    if isinstance(r.auth, Device):
        auth = {"device": r.auth.pk}
    else:
        require(r.session.session_key)
        auth = {"session": r.session.session_key}
    cache.set("vj.live.ticket:" + ref, {
        **auth, "profile": profile.pk, "event": event.pk,
    }, min(7200, int((event.ends - now()).total_seconds()) + 1))
    return private({"token": token, "url": r.build_absolute_uri(f"/live/{event.pk}#access={token}")})


class LiveSignal(s.Serializer):
    action = s.ChoiceField(choices=["inspect", "join", "pulse", "leave", "offer", "answer", "ban"])
    peer = s.RegexField(r"\A[0-9a-f]{24}\Z", required=False)
    sdp = s.CharField(max_length=14000, trim_whitespace=False, required=False)


def authorized_profile(grant):
    profile = one(Profile, pk=grant["profile"], adult=True, sandbox=None, user__is_active=True)
    if "device" in grant:
        require(Device.objects.filter(pk=grant["device"], user_id=profile.user_id).exists())
    else:
        session = import_module(settings.SESSION_ENGINE).SessionStore(grant["session"])
        require(get_user(SimpleNamespace(session=session)).pk == profile.user_id)
    return profile


@extend_schema(request=LiveSignal, responses=dict)
@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([LiveRoomThrottle])
@transaction.atomic
def signals(r, pk):
    match = re.fullmatch(LIVE_TOKEN, r.headers.get("Authorization", ""))
    require(not settings.SANDBOX and match)
    ref = digest(match[1].encode("ascii"))
    grant = cache.get("vj.live.ticket:" + ref)
    require(grant and grant["event"] == pk)
    profile = authorized_profile(grant)
    event = admitted(profile, pk, lock=True)
    host = profile.role == "employer"
    command = valid(LiveSignal, r).validated_data
    action = command["action"]
    if action == "inspect":
        return private({"title": event.title, "host": host, "ice": ice_configuration(event.pk)})
    name = ref[:24]
    current = now().timestamp()
    key = f"vj.live.room:{event.pk}"
    state = cache.get(key) or {"members": {}, "messages": []}
    members = {
        identity: row for identity, row in state["members"].items()
        if row["pulse"] > current - PULSE_TIMEOUT
    }
    if host:
        guests = {row["profile"] for row in members.values() if not row["host"]}
        permitted = set(viewers(event).filter(candidate_id__in=guests).values_list("candidate_id", flat=True))
        members = {identity: row for identity, row in members.items()
                   if row["host"] or row["profile"] in permitted}
    if action == "join":
        other_hosts = any(row["host"] and row["profile"] != profile.pk for row in members.values())
        guests = sum(not row["host"] and row["profile"] != profile.pk for row in members.values())
        if (host and other_hosts) or (not host and guests >= min(event.capacity, VIEWERS)):
            return private({"detail": "Video room is at capacity."}, 409)
        members = {identity: row for identity, row in members.items()
                   if row["profile"] != profile.pk or identity == name}
        if name not in members:
            audit(profile.user, "live.join", event.pk)
    else:
        require(name in members)
    messages = [row for row in state["messages"] if row["time"] > current - SIGNAL_TIMEOUT
                and row["from"] in members and row["to"] in members]
    if action == "leave":
        members.pop(name, None)
    else:
        members[name] = {"pulse": current, "profile": profile.pk, "host": host}
    if action in ("offer", "answer", "ban"):
        target = command.get("peer")
        require(target in members and members[target]["host"] != host)
        if action == "ban":
            require(host)
            Attendance.objects.filter(event=event, candidate_id=members[target]["profile"]).update(banned=True)
            members.pop(target, None)
            audit(profile.user, "live.ban", event.pk)
        else:
            sdp = command.get("sdp", "")
            require((action == "offer") == host and sdp.startswith(("v=0\r\n", "v=0\n")))
            messages = [row for row in messages if (row["from"], row["to"]) != (name, target)]
            messages.append({"from": name, "to": target, "type": action, "sdp": sdp, "time": current})
    reading = action in ("join", "pulse")
    incoming = [row for row in messages if reading and row["to"] == name and row["from"] in members]
    cache.set(key, {"members": members, "messages": [
        row for row in messages if (not reading or row["to"] != name) and row["from"] in members and row["to"] in members
    ]}, SIGNAL_TIMEOUT)
    peers = [identity for identity, row in members.items() if row["host"] != host]
    return private({"peers": peers, "messages": [
        {"peer": row["from"], "type": row["type"], "sdp": row["sdp"]} for row in incoming
    ]})
