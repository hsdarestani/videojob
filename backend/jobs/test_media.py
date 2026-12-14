from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from .models import Application, Asset, Audit, Company, Job, Membership, Profile, User


class MediaAccess(TestCase):
    def setUp(self):
        cache.clear()
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.enterContext(override_settings(MEDIA_ROOT=self.root))
        self.clients = []
        self.users = []
        for i in range(3):
            u = User.objects.create_user(username=str(i))
            Profile.objects.create(
                user=u,
                role="employer" if i else "candidate",
                adult=True,
                profession="Chef",
                city="Berlin",
                consent_version="test",
            )
            client = APIClient()
            client.force_authenticate(user=u)
            self.users.append(u)
            self.clients.append(client)
        self.candidate, self.employer, self.other = self.clients
        self.asset = Asset.objects.create(
            owner=self.users[0],
            kind="cv",
            state="ready",
            approved=True,
            file=SimpleUploadedFile("test.pdf", b"private"),
        )
        self.org = Company.objects.create(approved=True)
        Membership.objects.create(company=self.org, user=self.users[1])
        self.base = f"/api/assets/{self.asset.pk}/"
        self.url = self.base + "document.pdf"
        self.control = self.base + "approve/"

    def submit(self):
        job = Job.objects.create(company=self.org, title="Chef")
        response = self.candidate.post(
            f"/api/jobs/{job.pk}/apply/",
            {"documents": [str(self.asset.pk)], "consent": True},
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        return Application.objects.get(pk=response.data["id"])

    def test_suspended_video_owner_is_not_streamable(self):
        asset = Asset.objects.create(owner=self.users[1], kind="job", state="ready", approved=True)
        job = Job.objects.create(company=self.org, title="Chef")
        job.videos.add(asset)
        folder = self.root / "hls" / str(asset.pk)
        folder.mkdir(parents=True)
        (folder / "index.m3u8").write_text("#EXTM3U")
        url = f"/api/assets/{asset.pk}/index.m3u8"
        self.assertEqual(self.candidate.get(url).status_code,200)
        self.assertEqual(self.candidate.get("/api/jobs/").data[0]["videos"],[str(asset.pk)])
        User.objects.filter(pk=self.users[1].pk).update(is_active=False)
        self.assertEqual(self.candidate.get(url).status_code,403)
        self.assertEqual(self.candidate.get("/api/jobs/").data[0]["videos"],[])

    def test_owner_revocation_is_durable(self):
        self.submit()
        download = self.employer.get(self.url)
        self.assertEqual(download["Cache-Control"], "private, no-store")
        self.assertEqual(b"".join(download.streaming_content), b"private")
        self.assertEqual(Audit.objects.filter(action="asset.read").count(), 1)
        self.assertEqual(self.other.get(self.url).status_code, 403)
        self.assertEqual(self.employer.delete(self.control).status_code, 404)
        for consent in [False, True]:
            response = self.candidate.post(
                self.control, {"consent": consent}, format="json"
            )
            self.assertEqual(response.status_code, 204)
            self.assertEqual(self.employer.get(self.url).status_code, 403)
            self.assertEqual(
                self.employer.get("/api/applications/").data[0]["documents"], []
            )
        self.submit()
        self.assertEqual(self.employer.get(self.url).status_code, 200)
        source = Path(self.asset.file.path)
        preview = self.root / "hls" / str(self.asset.pk) / "preview.txt"
        preview.parent.mkdir(parents=True)
        preview.write_text("test")
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.candidate.delete(self.control).status_code, 204)
        self.assertEqual(self.employer.get(self.url).status_code, 404)
        self.assertFalse(source.exists() or preview.exists())

    def test_certificate_explicit_recipient_and_revocation(self):
        self.asset.kind = "certificate"
        self.asset.save(update_fields=["kind"])
        self.assertEqual(self.employer.get(self.url).status_code, 403)
        app = self.submit()
        self.assertEqual(self.employer.get(self.url).status_code, 200)
        self.assertEqual(self.other.get(self.url).status_code, 403)
        self.assertEqual(self.candidate.post(f"/api/applications/{app.pk}/revoke/", {"asset": str(self.asset.pk)}).status_code, 204)
        self.assertEqual(self.employer.get(self.url).status_code, 403)

    def test_application_introduction_video(self):
        self.asset.kind = "intro"
        self.asset.save(update_fields=["kind"])
        folder = self.root / "hls" / str(self.asset.pk)
        folder.mkdir(parents=True)
        for name, data in {"index.m3u8": b"#EXTM3U\n360.m3u8", "360.m3u8": b"#EXTM3U\n3600.ts", "3600.ts": b"private"}.items():
            (folder / name).write_bytes(data)
        master = self.base + "index.m3u8"
        self.assertEqual(self.employer.get(master).status_code, 403)
        app = self.submit()
        self.assertEqual(self.employer.get("/api/applications/").data[0]["intro"], self.asset.pk)
        for name in ("index.m3u8", "360.m3u8", "3600.ts"):
            response = self.employer.get(self.base + name)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response["Cache-Control"], "private, no-store")
            # Exhaust Django's test-client wrapper so it disconnects the
            # connection cleanup signal for the surrounding test transaction.
            self.assertEqual(b"".join(response.streaming_content), (folder / name).read_bytes())
            self.assertEqual(self.other.get(self.base + name).status_code, 403)
        self.assertEqual(self.candidate.post(
            f"/api/applications/{app.pk}/revoke/", {"asset": str(self.asset.pk)},
        ).status_code, 204)
        self.assertEqual(self.employer.get(master).status_code, 403)
        self.assertEqual(self.employer.get(self.base + "3600.ts").status_code, 403)

    def test_detach_is_application_specific(self):
        a, b = self.submit(), self.submit()
        endpoint = f"/api/applications/{a.pk}/revoke/"
        data = {"asset": str(self.asset.pk)}
        self.assertEqual(self.employer.post(endpoint, data).status_code, 403)
        self.assertEqual(self.candidate.post(endpoint, data).status_code, 204)
        self.assertFalse(a.documents.exists())
        self.assertTrue(b.documents.exists())
        self.assertEqual(self.employer.get(self.url).status_code, 200)
        b.status = "withdrawn"
        b.save()
        self.assertEqual(self.employer.get(self.url).status_code, 403)

    def test_share_and_replace_introduction_for_one_application(self):
        first, second = self.submit(), self.submit()
        clips = [
            Asset.objects.create(owner=self.users[0], kind="intro", state="ready", approved=True)
            for _ in range(2)
        ]
        endpoint = f"/api/applications/{first.pk}/introduction/"
        for clip in clips:
            data = {"asset": str(clip.pk), "consent": True}
            self.assertEqual(self.employer.post(endpoint, data).status_code, 404)
            self.assertEqual(self.candidate.post(endpoint, data).status_code, 204)
        self.assertEqual(list(first.documents.filter(kind="intro")), [clips[1]])
        self.assertFalse(second.documents.filter(kind="intro").exists())
        first.anonymous = True
        first.save(update_fields=["anonymous"])
        self.assertEqual(self.candidate.post(endpoint, {"asset": str(clips[0].pk), "consent": True}).status_code, 404)

    def test_read_checks_current_permissions(self):
        a = self.submit()
        self.users[0].profile.blocked.add(self.org)
        self.assertEqual(self.employer.get(self.url).status_code, 403)
        self.users[0].profile.blocked.clear()
        for attr, value in [
            ("anonymous", True),
            ("status", "rejected"),
            ("status", "closed"),
        ]:
            original = getattr(a, attr)
            setattr(a, attr, value)
            a.save()
            self.assertEqual(self.employer.get(self.url).status_code, 403)
            setattr(a, attr, original)
        a.save()
        self.assertEqual(self.employer.get(self.url).status_code, 200)
        Membership.objects.all().delete()
        self.assertEqual(self.employer.get(self.url).status_code, 403)

    def image_upload(self, client, kind):
        import subprocess
        from .tasks import process
        payload = subprocess.check_output([
            "ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=red:s=64x64",
            "-frames:v", "1", "-threads", "1", "-c:v", "png", "-f", "image2pipe", "-"
        ])
        with patch("jobs.media.enqueue", side_effect=process), patch("jobs.tasks.scan") as scan:
            with self.captureOnCommitCallbacks(execute=True):
                response = client.post("/api/assets/", {
                    "kind": kind, "file": SimpleUploadedFile("test.xyz", payload)
                })
            self.assertEqual(response.status_code, 202, response.data)
            scan.assert_called_once()
        asset = Asset.objects.get(pk=response.data["id"])
        self.assertEqual(asset.state, "ready")
        base = f"/api/assets/{asset.pk}/"
        self.assertTrue(b"".join(client.get(base + "image.jpg").streaming_content).startswith(b"\xff\xd8"))
        self.assertEqual(client.post(base + "approve/", {"consent": True}, format="json").status_code, 204)
        return asset

    def test_explicit_photo_grant(self):
        self.asset = self.image_upload(self.candidate, "photo")
        url = f"/api/assets/{self.asset.pk}/image.jpg"
        self.assertEqual(self.employer.get(url).status_code, 403)
        app = self.submit()
        self.assertEqual(self.employer.get(url).status_code, 200)
        row = self.employer.get("/api/applications/").data[0]
        self.assertEqual(row["photo"], self.asset.pk)
        self.assertEqual(row["documents"], [])
        self.assertEqual(self.other.get(url).status_code, 403)
        app.anonymous = True
        app.save()
        self.assertEqual(self.employer.get(url).status_code, 403)
        self.assertIsNone(self.employer.get("/api/applications/").data[0]["photo"])
        app.anonymous = False
        app.save()
        self.assertEqual(self.candidate.post(f"/api/applications/{app.pk}/revoke/", {"asset": str(self.asset.pk)}).status_code, 204)
        self.assertEqual(self.employer.get(url).status_code, 403)

    def test_edited_video_exports(self):
        import json
        from .tasks import process, run
        for source in ("still", "clip"):
            src = self.root / ("src.png" if source == "still" else "src.mp4")
            run("ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=black:s=128x192:rate=24",
                "-threads", "1", "-frames:v", "1" if source == "still" else "48", str(src))
            payload = src.read_bytes()
            recipe = dict(source=source, template="sun", caption="%{pts} Office",
                          start=0 if source == "still" else 1, end=1 if source == "still" else 2,
                          licensed=True, reviewed=False)
            def submit():
                return self.employer.post("/api/assets/", {
                    "kind": "job", "file": SimpleUploadedFile("source", payload), "recipe": json.dumps(recipe)
                })
            self.assertEqual(submit().status_code, 400)
            recipe["reviewed"] = True
            with patch("jobs.media.enqueue", side_effect=process), patch("jobs.tasks.scan"):
                with self.captureOnCommitCallbacks(execute=True):
                    result = submit()
            self.assertEqual(result.status_code, 202, result.data)
            asset = Asset.objects.get(pk=result.data["id"])
            self.assertEqual(asset.state, "ready", source)
            self.assertFalse(asset.approved)
            self.assertEqual(asset.duration, 1)
            self.assertEqual(asset.file.read(), payload)
            base = f"/api/assets/{asset.pk}/"
            self.assertEqual(self.employer.get(base + "index.m3u8").status_code, 200)
            self.assertEqual(self.candidate.get(base + "index.m3u8").status_code, 403)
            # Verify rendered accent pixels in the actual 360p video, not just metadata.
            segment = self.root / "hls" / str(asset.pk) / "3600.ts"
            pixel = run("ffmpeg", "-v", "error", "-i", str(segment), "-vf", "crop=2:2:10:90",
                        "-frames:v", "1", "-threads", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-")
            self.assertGreater(pixel[0], pixel[2] + 70)

    def test_owner_logo(self):
        logo = self.image_upload(self.employer, "logo")
        url = f"/api/assets/{logo.pk}/image.jpg"
        path = f"/api/companies/{self.org.pk}/content/"
        data = {"logo": str(logo.pk), "description": "Hello", "benefits": []}
        Job.objects.create(company=self.org, title="Chef")
        self.assertEqual(self.employer.patch(path, data, format="json").status_code, 404)
        Membership.objects.update(owner=True)
        self.assertEqual(self.employer.patch(path, data, format="json").status_code, 200)
        self.org.refresh_from_db()
        self.assertEqual(self.org.logo, logo)
        self.assertEqual(self.org.description, "Hello")
        self.assertEqual(self.candidate.get(url).status_code, 200)
        self.users[0].profile.blocked.add(self.org)
        self.assertEqual(self.candidate.get(url).status_code, 403)
        self.employer.post(f"/api/assets/{logo.pk}/approve/", {"consent": False}, format="json")
        self.org.refresh_from_db()
        self.assertIsNone(self.org.logo)

    def test_slideshow_renders_ordered_private_scenes(self):
        import json
        from .tasks import process, run

        images = []
        for color in ("red", "blue"):
            file = self.root / f"{color}.png"
            run("ffmpeg", "-v", "error", "-f", "lavfi", "-i", f"color={color}:s=180x320",
                "-frames:v", "1", "-threads", "1", str(file))
            images.append(SimpleUploadedFile(file.name, file.read_bytes()))
        with patch("jobs.media.enqueue", side_effect=process), patch("jobs.tasks.scan") as scan:
            with self.captureOnCommitCallbacks(execute=True):
                result = self.employer.post("/api/assets/slideshow/", {
                    "images": images,
                    "recipe": json.dumps({"template": "night", "framing": "fill", "seconds": 2,
                                          "captions": ["First", "Second"], "licensed": True, "reviewed": True}),
                })
        self.assertEqual(result.status_code, 202, result.data)
        self.assertEqual(scan.call_count, 2)
        asset = Asset.objects.get(pk=result.data["id"])
        self.assertEqual(asset.state, "ready")
        self.assertEqual(asset.duration, 4)
        self.assertFalse(asset.approved)
        root = self.root / "hls" / str(asset.pk)
        for when, channel in (("0.5", 0), ("2.5", 2)):
            pixel = run("ffmpeg", "-v", "error", "-i", str(root / "360.m3u8"), "-ss", when,
                        "-vf", "crop=2:2:10:90", "-frames:v", "1", "-threads", "1",
                        "-pix_fmt", "rgb24", "-f", "rawvideo", "-")
            self.assertGreater(pixel[channel], 150)

    def test_upload_limits(self):
        def upload():
            return self.candidate.post(
                "/api/assets/",
                {
                    "kind": "cv",
                    "file": SimpleUploadedFile("file.pdf", b"test"),
                },
            )

        with override_settings(DEV=False, SANDBOX=False):
            self.assertEqual(upload().status_code, 403)
        with override_settings(SANDBOX=True):
            self.assertEqual(upload().status_code, 403)
        with patch("jobs.media.LIMITS", {("cv", "certificate"): (1024, 1)}):
            self.assertEqual(upload().status_code, 400)
        self.assertEqual(Asset.objects.count(), 1)


@override_settings(
    STORAGES={
        "default": {"BACKEND": "django.core.files.storage.InMemoryStorage"},
        "staticfiles": {
            "BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"
        },
    }
)
class MediaWorker(TestCase):
    def setUp(self):
        cache.clear()
        self.owner = User.objects.create_user(username="cv")
        Profile.objects.create(
            user=self.owner, role="candidate", adult=True, consent_version="test"
        )
        self.c = APIClient()
        self.c.force_authenticate(user=self.owner)

    def upload(self, content, kind="cv"):
        from .tasks import process

        a = Asset.objects.create(
            owner=self.owner, kind=kind, file=SimpleUploadedFile("test", content)
        )
        with patch("jobs.tasks.scan") as scanner:
            process(str(a.pk))
            scanner.assert_called_once()
            process(str(a.pk))
            scanner.assert_called_once()
        a.refresh_from_db()
        return a

    @staticmethod
    def make_pdf(active=False):
        from io import BytesIO
        from pypdf import PdfWriter
        from pypdf.generic import DictionaryObject, NameObject, DecodedStreamObject

        writer = PdfWriter()
        page = writer.add_blank_page(612, 792)
        font = DictionaryObject(
            {
                NameObject("/Type"): NameObject("/Font"),
                NameObject("/Subtype"): NameObject("/Type1"),
                NameObject("/BaseFont"): NameObject("/Helvetica"),
            }
        )
        page[NameObject("/Resources")] = DictionaryObject(
            {NameObject("/Font"): DictionaryObject({NameObject("/F1"): font})}
        )
        content = DecodedStreamObject()
        content.set_data(b"BT /F1 12 Tf 25 720 Td (Example resume) Tj ET")
        page[NameObject("/Contents")] = writer._add_object(content)
        if active:
            writer.root_object[NameObject("/OpenAction")] = DictionaryObject(
                {NameObject("/S"): NameObject("/JavaScript")}
            )
        out = BytesIO()
        writer.write(out)
        return out.getvalue()

    def test_image_type_confusion(self):
        self.assertEqual(self.upload(b"<svg></svg>", "photo").state, "quarantine")
        self.assertEqual(self.upload(b"\xff\xd8\xffbad", "logo").state, "quarantine")

    def test_cv_preview_requires_owner_consent(self):
        asset = self.upload(self.make_pdf())
        self.assertEqual(asset.state, "ready")
        self.assertFalse(asset.approved)
        base = f"/api/assets/{asset.pk}/"
        self.assertEqual(self.c.get(base + "preview.txt").status_code, 404)
        endpoint = base + "extract/"
        self.assertEqual(self.c.post(endpoint).status_code, 403)
        response = self.c.post(endpoint, {"consent": True}, format="json")
        self.assertEqual(response.data["text"], "Example resume")
        self.assertEqual(response["Cache-Control"], "private, no-store")
        other = User.objects.create_user(username="other")
        Profile.objects.create(
            user=other, role="employer", adult=True, consent_version="test"
        )
        self.c.force_authenticate(user=other)
        self.assertEqual(
            self.c.post(endpoint, {"consent": True}, format="json").status_code, 404
        )

    def test_quarantine_for_corruption_type_confusion_and_active_pdf(self):
        for content, kind in [
            (b"%PDF-unsafe", "cv"),
            (self.make_pdf(active=True), "certificate"),
            (self.make_pdf(), "job"),
            (b"\x00\x00\x00\x10ftypinvalid", "intro"),
        ]:
            with self.subTest(kind=kind):
                asset = self.upload(content, kind)
                self.assertEqual(asset.state, "quarantine")
                self.assertFalse(asset.approved)

    def test_video_duration_limits_before_export(self):
        from .tasks import run, transcode
        with TemporaryDirectory() as tmp:
            for limit in (90, 180):
                with self.subTest(seconds=limit+1):
                    source=Path(tmp)/f"long-{limit}.webm"
                    output=Path(tmp)/f"out-{limit}"
                    run("ffmpeg", "-v", "error", "-f", "lavfi", "-i",
                        "color=c=black:s=64x96:r=1", "-t", str(limit+1),
                        "-threads", "1", "-c:v", "libvpx", str(source))
                    with self.assertRaisesRegex(ValueError, "Invalid media streams"):
                        transcode(source, output, limit)
                    self.assertFalse(output.exists())

    def test_webm_audio_hls_and_thumbnail_on_nonfilesystem_store(self):
        from .tasks import run

        with TemporaryDirectory() as tmp:
            src = Path(tmp) / "study.webm"
            run(
                "ffmpeg",
                "-cpucount",
                "1",
                "-v",
                "error",
                "-f",
                "lavfi",
                "-i",
                "testsrc2=size=128x192:rate=24",
                "-f",
                "lavfi",
                "-i",
                "sine=frequency=440:sample_rate=48000",
                "-t",
                "1",
                "-threads",
                "1",
                "-c:v",
                "libvpx",
                "-c:a",
                "libopus",
                str(src),
            )
            a = self.upload(src.read_bytes(), "intro")
        self.assertEqual(a.state, "ready")
        base = f"/api/assets/{a.pk}/"
        for name in (
            "index.m3u8",
            "360.m3u8",
            "720.m3u8",
            "3600.ts",
            "7200.ts",
            "thumbnail.jpg",
        ):
            response = self.c.get(base + name)
            self.assertEqual(response.status_code, 200)
            body = b"".join(response.streaming_content)
            self.assertTrue(body)
            if name == "thumbnail.jpg":
                self.assertEqual(response["Content-Type"], "image/jpeg")
                self.assertTrue(body.startswith(b"\xff\xd8"))

    def test_child_limits_and_environment(self):
        import json
        import os
        import sys
        from .tasks import run

        with patch.dict(os.environ, {"VJ_PRIVATE_TEST": "secret"}):
            result = json.loads(
                run(
                    sys.executable,
                    "-c",
                    "import os,json,resource as r; print(json.dumps([os.getenv('VJ_PRIVATE_TEST'),"
                    "r.getrlimit(r.RLIMIT_AS)[0], r.getrlimit(r.RLIMIT_NOFILE)[0]]))",
                )
            )
        self.assertEqual(result, [None, 768 * 1024**2, 64])

    def test_retention_ignores_ready_media_and_requires_explicit_window(self):
        from datetime import timedelta
        from io import StringIO
        from django.core.management import call_command
        from django.utils.timezone import now

        def command(apply=False):
            with self.captureOnCommitCallbacks(execute=True):
                call_command(
                    "media_retention", hours=48, apply=apply, stdout=StringIO()
                )

        ready = self.upload(self.make_pdf())
        failed = self.upload(b"invalid")
        waiting = Asset.objects.create(owner=self.owner, kind="cv", state="processing")
        Asset.objects.update(created=now() - timedelta(days=4))
        command()
        self.assertEqual(Asset.objects.count(), 3)
        command(True)
        self.assertEqual(Asset.objects.count(), 2)
        self.assertFalse(failed.file.storage.exists(failed.file.name))
        waiting.refresh_from_db()
        self.assertEqual(waiting.state, "quarantine")
        command(True)
        self.assertEqual(Asset.objects.get().pk, ready.pk)


@override_settings(SANDBOX=True)
class SharedStudies(TestCase):
    def test_only_generated_studies_on_available_copies_are_shared(self):
        from django.core.management import call_command

        cache.clear()
        call_command("demo")
        source = Job.objects.order_by("pk").first()
        studio = User.objects.get(username="studio@example.invalid")
        attrs = dict(owner=studio, kind="job", approved=True, state="ready", duration=8)
        clip = Asset.objects.create(**attrs)
        upload = Asset.objects.create(**attrs, file="incoming/private.mp4")
        source.videos.add(clip, upload)
        browser = APIClient()
        self.assertEqual(browser.post("/api/demo/", {"role": "candidate"}).status_code, 200)
        copy = Job.objects.get(company__sandbox__isnull=False, title=source.title)
        self.assertEqual(list(copy.videos.all()), [clip])
        copy.videos.add(upload)  # Legacy pairs copied all source attachments.

        def listed():
            return [pk for job in browser.get("/api/jobs/").data for pk in job["videos"]]

        def read(asset):
            return browser.get(f"/api/assets/{asset.pk}/index.m3u8").status_code

        with TemporaryDirectory() as root, self.settings(MEDIA_ROOT=Path(root)):
            for asset in [clip, upload]:
                folder = Path(root) / "hls" / str(asset.pk)
                folder.mkdir(parents=True)
                (folder / "index.m3u8").write_text("#EXTM3U")
            self.assertEqual(listed(), [str(clip.pk)])
            self.assertEqual(read(clip), 200)
            self.assertEqual(read(upload), 403)
            with self.settings(SANDBOX=False):
                self.assertEqual(listed(), [])
                self.assertEqual(read(clip), 403)
            copy.suspended = True
            copy.save()
            self.assertEqual(read(clip), 403)
            copy.suspended = False
            copy.save()
            source.videos.remove(clip)
            self.assertEqual(listed(), [])
            self.assertEqual(read(clip), 403)
