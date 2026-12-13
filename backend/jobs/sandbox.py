from . import schema as doc
from drf_spectacular.utils import extend_schema

"""Ephemeral pairs of synthetic identities. Disabled outside isolated staging."""

from uuid import uuid4
from django.conf import settings
from django.contrib.auth import login
from django.db import transaction
from django.http import Http404
from rest_framework.authentication import SessionAuthentication
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.exceptions import Throttled
from .models import User, Company, Membership, Profile, Job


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
    key = request.session.get("pair")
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
                    videos = list(original.videos.all())
                    original.pk = None
                    original.company = c
                    original.save()
                    original.videos.set(videos)
    u = User.objects.get(profile__sandbox=key, profile__role=role)
    login(request, u)
    request.session["pair"] = key
    return Response({"role": role})
