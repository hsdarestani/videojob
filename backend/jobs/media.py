from . import schema as doc
from drf_spectacular.utils import extend_schema
import re, shutil
from uuid import uuid4
from django.conf import settings
from django.db import transaction
from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404 as one
from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError, PermissionDenied
from .tasks import process
from .models import Asset, Audit
from .discovery import available
from .views import permitted, require


def erase(a):
    def clean():
        a.file.storage.delete(a.file.name)
        shutil.rmtree(settings.MEDIA_ROOT / "hls" / str(a.pk), ignore_errors=True)

    transaction.on_commit(clean)


@extend_schema(request=doc.Upload, responses=dict)
@api_view(["GET", "POST"])
def assets(r):
    if r.method == "GET":
        return Response(
            list(
                Asset.objects.filter(owner=r.user).values(
                    "id", "kind", "state", "duration", "approved"
                )
            )
        )
    require(not settings.SANDBOX)
    kind = r.data.get("kind")
    require(
        r.user.profile.adult
        and (
            kind in ("cv", "certificate", "intro")
            if r.user.profile.role == "candidate"
            else kind == "job"
        )
    )
    f = r.FILES.get("file")
    if not f or f.size > (10 if kind in ["cv", "certificate"] else 100) * 1024**2:
        raise ValidationError("Invalid upload")
    f.name = uuid4().hex
    a = Asset.objects.create(file=f, owner=r.user, kind=kind)
    transaction.on_commit(lambda: process.delay(str(a.pk)))
    return Response({"id": a.pk}, 202)


@extend_schema(request=doc.Consent, responses={204: None})
@api_view(["POST"])
def approve(r, pk):
    a = one(Asset, owner=r.user, pk=pk, state="ready")
    require(r.data.get("consent") is True)
    a.approved = True
    a.save()
    Audit.objects.create(actor=r.user, action="asset.approve", reference=str(pk))
    return Response(status=204)


@extend_schema(operation_id="download_media", responses=bytes)
@api_view(["GET"])
def file(r, pk, name):
    a = one(Asset, pk=pk, state="ready")
    owner = a.owner_id == r.user.id
    if name == "document.pdf" and a.kind in ("cv", "certificate"):
        require(
            owner
            or permitted(r.user)
            .filter(documents=a, anonymous=False)
            .exclude(status="withdrawn")
            .exists()
        )
        resp = FileResponse(
            a.file.open("rb"),
            as_attachment=True,
            filename="document.pdf",
            content_type="application/pdf",
        )
    else:
        if not re.fullmatch(r"(index|360|720)\.m3u8|(360|720)\d+\.ts", name):
            raise Http404()
        require(
            owner
            or (
                a.approved
                and a.kind == "job"
                and available(r.user.profile).filter(videos=a).exists()
            )
        )
        path = settings.MEDIA_ROOT / "hls" / str(pk) / name
        if not path.is_file():
            raise Http404()
        resp = FileResponse(
            path.open("rb"),
            content_type="video/mp2t"
            if name.endswith(".ts")
            else "application/vnd.apple.mpegurl",
        )
    resp["Cache-Control"] = "private, no-store"
    return resp
