"""Private assets. Authorization is evaluated on every request, including HLS segments."""

import re
from tempfile import TemporaryFile
from uuid import uuid4
from zipfile import ZipFile

from os import environ

from django.conf import settings
from django.core.files import File
from django.db import transaction
from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404 as one
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.decorators import api_view
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from . import schema as doc
from .asset_store import delete_files, derivative, open_private
from .discovery import available
from .events import signal_update
from .video_access import visible_job_clip
from .models import Asset, Audit, Company, Profile
from .tasks import process
from .views import permitted, require, valid

DOCUMENTS = ("cv", "certificate")
IMAGES = ("photo", "logo")
VIDEOS = ("intro", "job")
RENDITION = r"(index|360|720)\.m3u8|(360|720)\d+\.ts|thumbnail\.jpg"
MIB = 1024**2
# Engineering ceilings for controlled testing, independent of commercial tiers.
LIMITS = {IMAGES: (4 * MIB, 4), DOCUMENTS: (10 * MIB, 12), VIDEOS: (100 * MIB, 3)}


def erase(a):
    # Deleting a model clears its primary key before on_commit runs.
    pk, name, storage = a.pk, a.file.name, a.file.storage
    transaction.on_commit(lambda: delete_files(pk, name, storage))


def enqueue(pk):
    try:
        process.delay(str(pk))
    except Exception:
        Asset.objects.filter(pk=pk, state="queued").update(state="quarantine")


def inspect_upload_request(r, max_size):
    require(not settings.SANDBOX)
    if not settings.DEV:
        from .scanner import ready
        from rest_framework.exceptions import APIException

        require(environ.get("VJ_PRIVATE_SCANNER") == "1")
        if not ready():
            class ScannerUnavailable(APIException):
                status_code = 503
                default_detail = "Upload inspection unavailable"
            raise ScannerUnavailable()
    length = r.META.get("CONTENT_LENGTH", "")
    if not length or not length.isascii() or not length.isdecimal() or len(length) > 10 or int(length) > max_size:
        raise ValidationError("Invalid upload length")


@extend_schema(request=doc.Upload, responses=dict)
@api_view(["GET", "POST"])
def assets(r):
    if r.method == "GET":
        rows = Asset.objects.filter(owner=r.user)
        if str(r.user.profile.sandbox) == "a241e65f-d374-49d8-a157-8edc19612155":
            from django.db.models import Q
            rows = rows.filter(~Q(kind__in=("intro", "job")) | Q(pk__in=(
                "3d4a6a34-08aa-5cd0-a253-a93ee9838592",
                "cbf6ce43-8c35-598b-a3b1-79ee1e03fcf8",
                "46061840-5d76-570e-b76d-983f57033aab",
                "57956ad8-3ff1-5980-8106-3f3076f7c4d2",
                "4d522dda-12b0-571b-868c-ec19d4dbd2e2",
            )))
        return Response(
            list(
                rows.order_by("-created")
                .values("id", "created", "kind", "state", "duration", "approved", "moderation_note", "appeal")
            )
        )
    require(r.user.profile.sandbox is None)
    inspect_upload_request(r, 101 * MIB)
    if len(r.FILES) != 1 or len(r.FILES.getlist("file")) != 1:
        raise ValidationError("One file required")
    data = valid(doc.Upload, r).validated_data
    kind, upload = data["kind"], data["file"]
    recipe = None
    if "recipe" in data:
        require(kind == "job")
        edit = doc.EditRecipe(data=data["recipe"])
        edit.is_valid(raise_exception=True)
        recipe = edit.validated_data
        if recipe["source"] == "still" and upload.size > 4 * MIB:
            raise ValidationError("Image too large")
    kinds = DOCUMENTS if kind in DOCUMENTS else IMAGES if kind in IMAGES else VIDEOS
    max_size, count = LIMITS[kinds]
    if not 0 < upload.size <= max_size:
        raise ValidationError("Invalid upload size")
    # Ignore the supplied filename and Content-Type. The worker verifies actual bytes.
    upload.name = uuid4().hex
    with transaction.atomic():
        profile = one(Profile.objects.select_for_update(), user=r.user)
        require(
            profile.adult
            and (
                kind in (*DOCUMENTS, "intro", "photo")
                if profile.role == "candidate"
                else profile.role == "employer" and kind in ("job", "logo")
            )
        )
        # Include pending and quarantined uploads when reserving slots.
        if Asset.objects.filter(owner=r.user, kind__in=kinds).count() >= count:
            raise ValidationError("Storage limit reached")
        a = Asset.objects.create(file=upload, owner=r.user, kind=kind, recipe=recipe)
        transaction.on_commit(lambda: enqueue(a.pk))
    return Response({"id": a.pk}, 202)


@extend_schema(request=doc.StoryUpload, responses=dict)
@api_view(["POST"])
def slideshow(r):
    inspect_upload_request(r, 25 * MIB)
    require(r.user.profile.adult and r.user.profile.role == "employer" and r.user.profile.sandbox is None)
    form = valid(doc.StoryUpload, r).validated_data
    edit = doc.StoryRecipe(data=form["recipe"])
    edit.is_valid(raise_exception=True)
    recipe = {**edit.validated_data, "source": "slideshow"}
    images = form["images"]
    if set(r.FILES) != {"images"} or len(images) != len(recipe["captions"]):
        raise ValidationError("One image and caption field per scene are required")
    if any(not 0 < item.size <= 4 * MIB for item in images):
        raise ValidationError("Images must be at most 4 MiB each")
    # Archive names are generated here. The worker extracts individually
    # bounded entries, so no client-supplied paths enter the private storage.
    with TemporaryFile() as temp:
        with ZipFile(temp, "w") as archive:
            for index, item in enumerate(images):
                with archive.open(f"{index}.image", "w") as scene:
                    for chunk in item.chunks():
                        scene.write(chunk)
        temp.seek(0)
        with transaction.atomic():
            one(Profile.objects.select_for_update(), user=r.user, adult=True, role="employer", sandbox=None)
            if Asset.objects.filter(owner=r.user, kind__in=VIDEOS).count() >= LIMITS[VIDEOS][1]:
                raise ValidationError("Storage limit reached")
            asset = Asset.objects.create(file=File(temp, name=uuid4().hex), owner=r.user, kind="job", recipe=recipe)
            transaction.on_commit(lambda: enqueue(asset.pk))
    return Response({"id": asset.pk}, 202)


@extend_schema(request=doc.Consent, responses={204: None})
@api_view(["POST", "DELETE"])
@transaction.atomic
def approve(r, pk):
    a = one(Asset.objects.select_for_update(), owner=r.user, pk=pk)
    remove = r.method == "DELETE"
    consent = False if remove else r.data.get("consent")
    require(isinstance(consent, bool))
    if consent:
        require(r.user.profile.adult and a.state == "ready")
        action = "asset.approve"
    else:
        # Revocation must survive re-approval. Never resurrect old grants.
        for app in a.application_set.select_related("job__company"):
            signal_update(app)
        a.application_set.clear()
        a.job_set.clear()
        if a.kind == "logo":
            Company.objects.filter(logo=a).update(logo=None)
        action = "asset.revoke"
    if remove:
        action = "asset.delete"
        erase(a)
        a.delete()
    else:
        a.approved = consent
        a.save(update_fields=["approved"])
    Audit.objects.create(actor=r.user, action=action, reference=str(pk))
    return Response(status=204)


@extend_schema(request=dict, responses={204: None})
@api_view(["POST"])
@transaction.atomic
def appeal(r, pk):
    a = one(Asset.objects.select_for_update(), pk=pk, owner=r.user, state="held")
    require(r.user.profile.adult and not a.appeal and r.data.get("consent") is True)
    a.appeal = serializers.CharField(max_length=1000).run_validation(r.data.get("reason"))
    a.save(update_fields=["appeal"])
    Audit.objects.create(actor=r.user, action="asset.appeal", reference=str(pk))
    return Response(status=204)


class Revocation(serializers.Serializer):
    asset = serializers.UUIDField()


class IntroductionShare(Revocation):
    consent = serializers.BooleanField()


@extend_schema(request=IntroductionShare, responses={204: None})
@api_view(["POST"])
@transaction.atomic
def share_introduction(r, pk):
    profile = one(Profile.objects.select_for_update(), user=r.user, role="candidate", adult=True)
    data = valid(IntroductionShare, r).validated_data
    require(data["consent"])
    asset = one(Asset.objects.select_for_update(), pk=data["asset"], owner=r.user,
                kind="intro", state="ready", approved=True)
    app = one(
        permitted(r.user).select_for_update(of=("self",)).filter(
            anonymous=False, job__company__approved=True, job__company__sandbox=profile.sandbox,
        ).exclude(status__in=("withdrawn", "closed", "rejected", "hired"))
        .exclude(job__company__in=profile.blocked.all()),
        pk=pk,
    )
    previous = list(app.documents.filter(kind="intro").values_list("pk", flat=True))
    if previous != [asset.pk]:
        app.documents.remove(*previous)
        app.documents.add(asset)
        Audit.objects.create(actor=r.user, action="asset.share_introduction",
                             reference=f"{app.pk}/{asset.pk}")
        signal_update(app)
    return Response(status=204, headers={"Cache-Control": "private, no-store"})


@extend_schema(request=Revocation, responses={204: None})
@api_view(["POST"])
@transaction.atomic
def revoke(r, pk):
    # Revocation remains possible for closed, blocked and withdrawn applications.
    require(r.user.profile.role == "candidate")
    app = one(permitted(r.user).select_for_update(of=("self",)), pk=pk)
    asset = valid(Revocation, r).validated_data["asset"]
    a = one(app.documents.all(), pk=asset, owner=r.user, kind__in=(*DOCUMENTS, "photo", "intro"))
    app.documents.remove(a)
    Audit.objects.create(actor=r.user, action="asset.detach", reference=f"{pk}/{a.pk}")
    signal_update(app)
    return Response(status=204)


@extend_schema(request=doc.Consent, responses=dict)
@api_view(["POST"])
def extract(r, pk):
    """Owner-only preview. Never submit the result to an external service here."""
    require(r.user.profile.adult and r.data.get("consent") is True)
    a = one(Asset, pk=pk, owner=r.user, state="ready", kind="cv")
    with open_private(a.file.storage, derivative(pk, "preview.txt")) as source:
        text = source.read(80000).decode("utf-8")
    Audit.objects.create(actor=r.user, action="asset.preview", reference=str(pk))
    return Response({"text": text}, headers={"Cache-Control": "private, no-store"})


def application_attachment_visible(asset, user):
    profile = user.profile
    return (
        asset.approved
        and profile.adult
        and profile.role == "employer"
        and permitted(user)
        .filter(
            candidate_id=asset.owner_id,
            candidate__is_active=True,
            candidate__profile__adult=True,
            candidate__profile__sandbox=profile.sandbox,
            job__company__sandbox=profile.sandbox,
            documents=asset,
            anonymous=False,
        )
        .exclude(status__in=["withdrawn", "closed", "rejected"])
        .exists()
    )


@extend_schema(operation_id="download_media", responses=bytes)
@api_view(["GET"])
def file(r, pk, name):
    a = one(Asset, pk=pk, state="ready")
    owner = a.owner_id == r.user.id
    image = name == "image.jpg" and a.kind in IMAGES
    if image and a.kind == "logo":
        p = r.user.profile
        require(p.adult and (owner or (
            a.approved and a.owner.is_active and a.owner.profile.adult
            and a.owner.profile.sandbox == p.sandbox
            and (available(p).filter(company__logo=a).exists() or
                 Company.objects.filter(logo=a, sandbox=p.sandbox, membership__user=r.user).exists())
        )))
        resp = FileResponse(open_private(a.file.storage, derivative(pk, name)), content_type="image/jpeg")
    elif image or (name == "document.pdf" and a.kind in DOCUMENTS):
        require(
            (owner and (not image or r.user.profile.adult))
            or application_attachment_visible(a, r.user)
        )
        resp = FileResponse(
            open_private(a.file.storage, derivative(pk, name) if image else a.file.name),
            as_attachment=not image,
            filename=name,
            content_type="image/jpeg" if image else "application/pdf",
        )
        Audit.objects.create(actor=r.user, action="asset.read", reference=str(pk))
    else:
        if a.kind not in VIDEOS or not re.fullmatch(RENDITION, name):
            raise Http404()
        require(
            owner
            or (a.kind == "intro" and application_attachment_visible(a, r.user))
            or (
                visible_job_clip(a, r.user.profile.sandbox)
                and available(r.user.profile).filter(videos=a).exists()
            )
        )
        resp = rendition(a, name)
        if a.kind == "intro" and not owner and name == "index.m3u8":
            Audit.objects.create(actor=r.user, action="asset.read", reference=str(pk))
    resp["Cache-Control"] = "private, no-store"
    resp["X-Content-Type-Options"] = "nosniff"
    resp["Content-Security-Policy"] = "default-src 'none'; sandbox"
    return resp


def rendition(asset, name):
    types = {"jpg": "image/jpeg", "ts": "video/mp2t", "m3u8": "application/vnd.apple.mpegurl"}
    return FileResponse(
        open_private(asset.file.storage, derivative(asset.pk, name)),
        content_type=types[name.rsplit(".", 1)[-1]],
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
                 "Content-Security-Policy": "default-src 'none'; sandbox"},
    )


@extend_schema(responses=bytes)
@api_view(["GET"])
def moderation_clip(r, pk, name):
    require(r.user.is_staff and r.user.has_perm("jobs.change_asset"))
    if not re.fullmatch(RENDITION, name):
        raise Http404()
    asset = one(Asset, pk=pk, state="held", kind__in=VIDEOS,
                owner__profile__isnull=False, owner__profile__sandbox=None)
    if name == "index.m3u8":
        Audit.objects.create(actor=r.user, action="asset.review.preview", reference=str(pk))
    return rendition(asset, name)
