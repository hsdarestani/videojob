from . import schema as doc
from drf_spectacular.utils import extend_schema

"""Ephemeral pairs of synthetic identities. Disabled outside isolated staging."""

from secrets import token_urlsafe
from uuid import uuid4
from .auth import digest
from django.conf import settings
from django.contrib.auth import login
from django.db import transaction
from django.http import Http404
from rest_framework.authentication import SessionAuthentication
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.exceptions import Throttled
from .video_access import visible_job_clip
from .models import User, Company, Membership, Profile, Job, Device


@extend_schema(request=doc.SandboxRole, responses=doc.SandboxRole)
@api_view(["POST"])
@permission_classes([AllowAny])
@transaction.atomic
def demo(request):
    if not settings.SANDBOX:
        raise Http404()
    SessionAuthentication().enforce_csrf(request)
    role = request.data.get("role")
    if role not in ["employer", "candidate"]:
        raise Http404()
    device = request.data.get("device") is True
    key = request.session.get("pair")
    # A role switch renews the session but clean_demo expires both users
    # by creation time. An orphaned cookie must start a fresh isolated pair.
    if not device and key and not request.user.is_authenticated:
        request.session.flush()
        key = None
    if device:
        # Never bind native sessions to an old browser cookie. Only an
        # authenticated sandbox device can switch roles within its own pair.
        key = None
        if request.auth:
            key = request.user.profile.sandbox
            if not key:
                raise Http404()
    if not key:
        if Profile.objects.filter(sandbox__isnull=False).count() >= 1000:
            raise Throttled()
        key = uuid4().hex
        for kind in ["employer", "candidate"]:
            username = kind + "." + key + "@example.invalid"
            u = User.objects.create_user(username=username, email=username)
            Profile.objects.create(
                sandbox=key,
                user=u,
                adult=True,
                role=kind,
                consent_version="synthetic",
                city="Berlin",
                profession="Designer",
                employment="full",
            )
            if kind == "employer":
                for original in Job.objects.filter(
                    company__sandbox=None,
                    company__membership__user__username="studio@example.invalid",
                ).select_related("company"):
                    c = Company.objects.create(
                        name=original.company.name, approved=True, sandbox=key
                    )
                    Membership.objects.create(company=c, user=u, owner=True)
                    videos = [a for a in original.videos.select_related("owner__profile")
                              if visible_job_clip(a, key)]
                    original.pk = None
                    original.company = c
                    original.save()
                    original.videos.set(videos)
    try:
        u = User.objects.get(profile__sandbox=key, profile__role=role, is_active=True)
    except User.DoesNotExist:
        raise Http404()
    if device:
        secret = token_urlsafe(40)
        Device.objects.create(user=u, digest=digest(secret.encode()))
        if request.auth:
            request.auth.delete()
        response = Response({"role": role, "token": secret})
        response["Cache-Control"] = "private, no-store"
        return response
    login(request, u)
    request.session["pair"] = key
    return Response({"role": role})
