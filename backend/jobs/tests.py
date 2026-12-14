from django.conf import settings
import subprocess, tempfile
from pathlib import Path
from unittest.mock import patch
from django.test import TestCase, TransactionTestCase, override_settings
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient
from django.utils.timezone import now
from datetime import timedelta
from .models import (
    User,
    Application,
    Profile,
    Job,
    Company,
    Membership,
    Asset,
    Event,
    Signal,
)
from .tasks import process


@override_settings(PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class Workflows(TestCase):
    def setUp(self):
        cache.clear()
        self.c, self.e, self.out = [APIClient() for i in range(3)]
        self.users = []
        for i, client in enumerate([self.c, self.e, self.out]):
            u = User.objects.create_user(
                username=str(i), email=f"fixture{i}@example.invalid"
            )
            Profile.objects.create(
                user=u,
                role="candidate" if not i else "employer",
                adult=True,
                profession="Barista",
                city="Berlin",
                consent_version="test",
            )
            client.force_authenticate(user=u)
            self.users.append(u)
        self.org = Company.objects.create(name="Bohne", approved=True)
        Membership.objects.create(user=self.users[1], company=self.org, owner=True)
        self.data = dict(
            company=self.org.pk,
            title="Barista",
            city="Berlin",
            employment="part",
            country="DE",
            description="Kaffee",
            salary=19,
            period="hour",
            lat=52.52,
            lon=13.405,
        )
        self.j = Job.objects.create(**{**self.data, "company": self.org})
        self.base = f"/api/jobs/{self.j.id}/"

    def submit(self, **kwargs):
        result = self.c.post(
            self.base + "apply/", {"consent": True, **kwargs}, format="json"
        )
        self.assertEqual(result.status_code, 201, result.data)
        return "/api/applications/%s/" % result.data["id"]

    def test_registration(self):
        c = APIClient(enforce_csrf_checks=True)
        d = dict(
            consent=True,
            age="adult",
            email="dev@example.invalid",
            password="Generated-test-85!",
            role="candidate",
        )
        url = "/api/auth/register/"
        self.assertEqual(c.post(url, d).status_code, 403)
        token = c.get("/api/csrf/").json()["csrf"]
        self.assertEqual(c.post(url, d, HTTP_X_CSRFTOKEN=token).status_code, 200)
        self.assertEqual(c.get("/api/me/").data["email"], d["email"])
        self.assertEqual(
            c.patch("/api/me/", {"role": "employer"}, format="json").status_code, 403
        )
        token = c.get("/api/csrf/").json()["csrf"]
        self.assertEqual(c.post("/api/me/", HTTP_X_CSRFTOKEN=token).status_code, 204)
        self.assertEqual(c.get("/api/jobs/").status_code, 403)
        token = c.get("/api/csrf/").json()["csrf"]
        b = c.post("/api/auth/login/", {**d, "device": True}, HTTP_X_CSRFTOKEN=token)
        c.credentials(HTTP_AUTHORIZATION="Bearer " + b.data["token"])
        self.assertEqual(c.get("/api/jobs/").status_code, 200)
        c.post("/api/me/")
        self.assertEqual(c.get("/api/me/").status_code, 403)

    def test_account_erasure(self):
        from .models import Device, Ticket

        password = "Synthetic-erasure-09!"
        for user in self.users[:2]:
            user.set_password(password)
            user.save(update_fields=["password"])
        payload = {"password": password, "consent": True}
        for edits in ({"password": "wrong"}, {"consent": False}):
            self.assertEqual(self.c.delete("/api/me/", {**payload, **edits}, format="json").status_code, 403)
        candidate = self.users[0]
        candidate_pk = candidate.pk
        token = "synthetic-device-token"
        from .auth import digest

        Device.objects.create(user=candidate, digest=digest(token.encode()))
        device = APIClient()
        device.credentials(HTTP_AUTHORIZATION="Bearer " + token)
        self.assertEqual(device.delete("/api/me/", payload, format="json").status_code, 204)
        self.assertFalse(User.objects.filter(pk=candidate_pk).exists())
        self.assertEqual(device.get("/api/me/").status_code, 403)
        for _ in range(2):
            self.assertEqual(self.e.delete("/api/me/", payload, format="json").status_code, 202)
        self.assertEqual(Ticket.objects.filter(author=self.users[1], resolved=False).count(), 1)
        self.assertTrue(Membership.objects.filter(user=self.users[1], company=self.org, owner=True).exists())

    def test_company(self):
        result = self.out.post(
            "/api/companies/", {"name": "Vienna", "approved": True}, format="json"
        )
        self.assertFalse(result.data["approved"])
        for pk in [self.org.pk, result.data["id"]]:
            self.assertEqual(
                self.out.post(
                    "/api/jobs/", {**self.data, "company": pk}, format="json"
                ).status_code,
                400,
            )
        self.assertEqual(
            self.c.post("/api/jobs/", self.data, format="json").status_code, 403
        )
        self.assertEqual(
            self.e.post("/api/jobs/", self.data, format="json").status_code, 201
        )
        self.assertEqual(
            self.e.post(
                "/api/jobs/", {**self.data, "questions": ["a"] * 4}, format="json"
            ).status_code,
            400,
        )

    def test_filters(self):
        Job.objects.create(
            company=self.org, title="Other", publish=now() + timedelta(days=1)
        )
        Job.objects.create(
            company=self.org, title="Past", expires=now() - timedelta(seconds=1)
        )
        with self.assertNumQueries(3):
            result = self.c.get(
                "/api/jobs/?lat=52.52&lon=13.4&radius=10&q=bar&salary=18&period=hour&currency=EUR&city=Berlin&experience=0&employment=part"
            )
            self.assertEqual(len(result.data), 1, result.data)
        for q in [
            "salary=20",
            "q=other",
            "country=AT",
            "remote=true",
            "lat=50&lon=10&radius=30",
            "employment=mini",
            "industry=IT",
            "hours=40",
            "shifts=true",
            "immediate=true",
            "benefit=car",
        ]:
            self.assertEqual(self.c.get("/api/jobs/?" + q).data, [], q)

    def test_signals(self):
        for key in ["save", "like", "view"]:
            for _ in range(2):
                self.c.post(self.base + key + "/")
        self.assertEqual(Signal.objects.count(), 3)
        self.assertEqual(len(self.c.get("/api/jobs/?mode=saved").data), 1)
        self.assertEqual(self.c.get("/api/jobs/?mode=following").data, [])
        self.c.post(f"/api/companies/{self.org.pk}/follow/")
        self.assertEqual(len(self.c.get("/api/jobs/?mode=following").data), 1)
        self.c.post(self.base + "skip/")
        self.assertEqual(self.c.get("/api/jobs/").data, [])

    def test_discovery_links(self):
        path = f"/api/jobs/?job={self.j.pk}"
        self.assertEqual(self.c.get(path).data[0]["id"], self.j.pk)
        self.assertEqual(self.c.get("/api/jobs/?job=invalid").status_code, 400)
        self.c.post(self.base + "skip/")
        self.assertEqual(self.c.get(path).data, [])
        self.c.post("/api/reset/", {"consent": True}, format="json")
        self.submit()
        self.assertEqual(self.c.get(path).data, [])

    def test_saved_folders(self):
        self.c.post(self.base + "save/", {"folder": " Design "})
        self.assertEqual(self.c.get("/api/folders/").data, ["Design"])
        self.assertEqual(self.e.get("/api/folders/").status_code, 403)
        self.c.post(self.base + "save/", {})
        self.assertEqual(
            self.c.get("/api/jobs/?mode=saved&folder=Design").data[0]["folder"],
            "Design",
        )
        self.assertEqual(self.c.get("/api/jobs/?mode=saved&folder=Other").data, [])
        self.assertEqual(
            self.c.post(self.base + "save/", {"folder": "X" * 61}).status_code, 400
        )
        self.c.post(f"/api/companies/{self.org.pk}/block/")
        self.assertEqual(self.c.get("/api/folders/").data, [])
        self.assertEqual(self.c.get(f"/api/jobs/?job={self.j.pk}").data, [])

    def test_exact_filters(self):
        Job.objects.filter(pk=self.j.pk).update(
            benefits=["Childcare", "Lunch"], hours=32, shifts=True
        )
        for tag, n in [("car", 0), ("lunch", 1), ("Lunch", 1), ("Lunches", 0)]:
            self.assertEqual(
                len(self.c.get("/api/jobs/?hours=32&shifts=true&benefit=" + tag).data),
                n,
            )
        self.assertEqual(self.c.get("/api/jobs/?hours=31&shifts=true").data, [])

    def test_custom_application_questions(self):
        questions = ["When can you start?", "Which tools do you use?", "Preferred shift?"]
        result = self.e.post("/api/jobs/", {**self.data, "questions": questions}, format="json")
        self.assertEqual(result.status_code, 201, result.data)
        job = Job.objects.get(pk=result.data["id"])
        self.assertEqual(job.questions, questions)
        self.base = f"/api/jobs/{job.pk}/"
        for answers in [[], ["Monday"], ["Monday", "Figma", " "], ["a", "b", "c", "d"], ["x" * 501, "b", "c"]]:
            result = self.c.post(self.base + "apply/", {"consent": True, "answers": answers}, format="json")
            self.assertEqual(result.status_code, 400, result.data)
        self.assertFalse(Application.objects.filter(job=job).exists())
        answers = ["Monday", "Figma", "Morning"]
        result = self.c.post(self.base + "apply/", {"consent": True, "anonymous": True, "answers": answers}, format="json")
        self.assertEqual(result.status_code, 400)
        path = self.submit(answers=answers)
        # Later edits must not change the meaning of submitted answers.
        Job.objects.filter(pk=job.pk).update(questions=["Changed"])
        for client in (self.c, self.e):
            entry = client.get("/api/applications/").data[0]
            self.assertEqual(entry["questions"], questions)
            self.assertEqual(entry["answers"], answers)
            self.assertNotIn("application_questions", entry["profile"])
        self.assertEqual(self.out.get("/api/applications/").data, [])
        self.assertEqual(self.out.get(path + "export/").status_code, 404)
        exported = self.e.get(path + "export/")
        self.assertEqual(exported.status_code, 200)
        self.assertEqual(exported.data["questions"], questions)
        self.assertEqual(exported.data["answers"], answers)
        self.assertEqual(self.c.post(path + "withdrawn/").status_code, 200)
        hidden = self.e.get("/api/applications/").data[0]
        self.assertEqual(hidden["questions"], [])
        self.assertEqual(hidden["answers"], [])
        self.assertEqual(self.e.get(path + "export/").status_code, 404)

    def test_instant_application_consent_and_match(self):
        path = self.base + "apply/"
        payload = {"consent": True, "instant": True, "share_identity": True}
        self.assertEqual(self.c.post(path, payload, format="json").status_code, 403)
        self.c.patch("/api/me/", {"visibility": "visible", "preferences": {"instant": True, "cv": "Original CV"}}, format="json")
        candidate = self.e.get(self.base + "candidates/").data[0]
        self.assertEqual(self.e.post(self.base + "candidates/", {"alias": candidate["alias"]}).status_code, 201)
        req = self.c.get("/api/requests/").data[0]["id"]
        result = self.c.post(path, payload, format="json")
        self.assertEqual(result.status_code, 201, result.data)
        self.assertEqual(result.data["status"], "match")
        self.assertEqual(self.c.post(path, payload, format="json").status_code, 409)
        self.assertEqual(self.c.get("/api/requests/").data, [])
        self.assertEqual(self.c.post(f"/api/requests/{req}/accept/", {"consent": True}, format="json").status_code, 404)
        for mode in ("for-you", "saved", "following", "trending"):
            self.assertEqual(self.c.get("/api/jobs/", {"mode": mode}).data, [])
        self.c.patch("/api/me/", {"preferences": {"cv": "Changed CV"}}, format="json")
        self.assertEqual(self.e.get("/api/applications/").data[0]["profile"]["preferences"]["cv"], "Original CV")
        self.assertEqual(Application.objects.count(), 1)
        self.assertEqual(Event.objects.filter(status="match").count(), 1)

    def test_application(self):
        path = self.submit(message="Hi")
        self.assertEqual(
            self.c.post(self.base + "apply/", {"consent": True}).status_code, 409
        )
        self.assertEqual(self.c.get("/api/jobs/").data, [])
        self.assertEqual(self.e.get("/api/applications/").data[0]["message"], "Hi")
        self.assertEqual(self.c.post(path + "rejected/").status_code, 403)
        self.assertEqual(self.out.post(path + "match/").status_code, 404)
        self.assertEqual(self.e.post(path + "match/").status_code, 200)
        self.assertEqual(self.c.post(path + "withdrawn/").status_code, 200)
        self.assertEqual(self.e.get("/api/applications/").data[0]["profile"], {})
        self.assertEqual(self.e.post(path + "match/").status_code, 403)
        self.assertEqual(
            list(Event.objects.order_by("id").values_list("status", flat=True)),
            ["submitted", "match", "withdrawn"],
        )

    def test_anonymity(self):
        self.assertEqual(
            self.c.post(
                self.base + "apply/",
                dict(anonymous=True, consent=True, message="name"),
                format="json",
            ).status_code,
            400,
        )
        path = self.submit(anonymous=True)
        self.assertNotIn(b"fixture0", self.e.get("/api/applications/").content)
        self.assertEqual(self.out.get("/api/applications/").data, [])
        self.assertEqual(
            self.e.post(path + "reveal/", {"consent": True}, format="json").status_code,
            403,
        )
        self.c.post(path + "reveal/", {"consent": True}, format="json")
        self.assertIn(b"fixture0", self.e.get("/api/applications/").content)
        self.c.post(f"/api/companies/{self.org.pk}/block/")
        self.assertEqual(self.e.get("/api/applications/").data, [])
        self.assertEqual(self.e.get(path + "messages/").status_code, 404)

    def test_block_multiple_companies_across_locations(self):
        company = Company.objects.create(name="Second company", approved=True)
        Membership.objects.create(company=company,user=self.users[2],owner=True)
        jobs = [self.j, Job.objects.create(company=self.org,title="Office two",city="Hamburg"),
                Job.objects.create(company=company,title="Office three",city="Vienna",country="AT")]
        for job in jobs:
            self.assertEqual(self.c.post(f"/api/jobs/{job.pk}/apply/",{"consent":True},format="json").status_code,201)
        for cid in (self.org.pk,company.pk):
            self.assertEqual(self.c.post(f"/api/companies/{cid}/block/",{"enabled":True},format="json").status_code,200)
            self.assertEqual(self.c.get(f"/api/companies/{cid}/").status_code,404)
        self.assertEqual(self.e.get("/api/applications/").data,[])
        self.assertEqual(self.out.get("/api/applications/").data,[])
        for app in Application.objects.all():
            employer = self.e if app.job.company_id == self.org.pk else self.out
            self.assertEqual(employer.get(f"/api/applications/{app.pk}/messages/").status_code,404)
        self.assertEqual(self.c.get("/api/jobs/").data,[])
        self.assertEqual(self.c.post(f"/api/companies/{company.pk}/block/",{"enabled":False},format="json").status_code,200)
        self.assertEqual(len(self.out.get("/api/applications/").data),1)
        self.assertEqual(self.e.get("/api/applications/").data,[])

    def test_company_lookup_for_privacy_blocks(self):
        from uuid import uuid4

        employer = Company.objects.create(approved=True, name="Existing Employer")
        Company.objects.create(approved=False, name="Private Existing Employer")
        Company.objects.create(approved=True, sandbox=uuid4(), name="Sandbox Existing Employer")
        lookup = "/api/privacy/companies/"
        search = {"q": "existing employer"}
        self.assertEqual(self.e.post(lookup, search).status_code, 403)
        self.assertEqual(self.c.post(lookup, {"q": "x"}).status_code, 400)
        response = self.c.post(lookup, search)
        self.assertEqual(response.data, [{"id": employer.pk, "name": employer.name}])
        self.assertEqual(response.headers["Cache-Control"], "private, no-store")

        block = f"/api/companies/{employer.pk}/block/"
        self.assertEqual(self.c.post(block).status_code, 200)
        self.assertEqual(self.c.post(lookup, search).data, [])
        employer.approved = False
        employer.save(update_fields=["approved"])
        self.assertEqual(self.c.post(block, {"enabled": False}, format="json").status_code, 200)
        self.assertFalse(self.users[0].profile.blocked.filter(pk=employer.pk).exists())

    def test_activity_read_is_owner_scoped(self):
        self.submit()
        url = "/api/notifications/"
        event = self.c.get(url).data[0]
        self.assertTrue(event["unread"])
        payload = {"read": event["id"]}
        self.assertEqual(self.e.post(url, payload).status_code, 403)
        other = User.objects.create_user(username="other-candidate")
        Profile.objects.create(user=other, role="candidate", adult=True)
        self.out.force_authenticate(user=other)
        self.assertEqual(self.out.post(url, payload).status_code, 404)
        for _ in range(2):
            self.assertEqual(self.c.post(url, payload).status_code, 200)
        self.assertFalse(self.c.get(url).data[0]["unread"])

    def test_recent_conversations_do_not_sort_by_private_notes(self):
        path = self.submit() + "messages/"
        newer = Job.objects.create(**{**self.data, "company": self.org, "title":"Later"})
        second = Application.objects.create(job=newer, candidate=self.users[0], anonymous=False, snapshot={})
        self.e.post(path, {"kind":"chat","text":"Follow up"})
        self.e.post(f"/api/applications/{second.pk}/messages/", {"kind":"note","text":"Private"})
        url = "/api/applications/?sort=activity&limit=1"
        first = self.c.get(url).data[0]
        self.assertEqual(first["job"],self.j.title)
        rest = self.c.get(url + f"&before={first['id']}&activity={first['preview']['id']}").data
        self.assertEqual(rest[0]["id"],second.pk)
        self.assertIsNone(rest[0]["preview"])
        self.assertEqual(self.c.get(url+f"&before={second.pk}&activity=0").data,[])

    def test_inbox_privacy_cursors_and_retries(self):
        path = self.submit() + "messages/"
        payload = dict(kind="chat", text="Hello", request_id="3a5a7018-048f-41a5-9480-61027a7bd443")
        first = self.e.post(path, payload).data["id"]
        self.assertEqual(self.e.post(path, payload).data["id"], first)
        self.assertEqual(self.e.post(path, dict(payload, text="Different")).status_code, 409)
        last = self.e.post(path, dict(kind="chat", text="Second")).data["id"]
        note = self.e.post(path, dict(kind="note", text="Restricted")).data["id"]
        listing = "/api/applications/?unread=1"
        row = self.c.get(listing).data[0]
        self.assertEqual(row["preview"]["text"], "Second")
        self.assertEqual(row["unread"], 2)
        self.assertEqual(self.e.get(listing).data, [])
        self.assertEqual(self.c.get(path+"?limit=1").data[0]["id"], last)
        self.assertEqual(self.c.get(path+f"?limit=1&before={last}").data[0]["id"], first)
        self.assertEqual(self.out.post(path, {"read": last}).status_code, 404)
        self.assertEqual(self.c.post(path, {"read": note}).status_code, 404)
        for key in [last, first]:
            self.assertEqual(self.c.post(path, {"read": key}).status_code, 204)
        self.assertEqual(self.c.get(listing).data, [])
        self.c.post(path, {"kind":"chat", "text":"Personal"})
        self.c.post(path.replace("messages/", "withdrawn/"))
        self.assertNotIn(b"Personal", self.e.get("/api/applications/").content)

    def test_messages(self):
        path = self.submit() + "messages/"
        self.assertEqual(self.out.get(path).status_code, 404)
        self.assertEqual(
            self.c.post(path, {"text": "hey", "kind": "note"}).status_code, 403
        )
        self.assertEqual(
            self.e.post(path, {"text": "private", "kind": "note"}).status_code, 201
        )
        self.assertEqual(self.c.get(path).data, [])
        self.c.post(path, {"text": "Hallo", "kind": "chat"})
        self.assertEqual(self.e.get(path).data[-1]["text"], "Hallo")
        result = self.e.post(
            path,
            {
                "text": "phone",
                "kind": "interview",
                "starts": (now() + timedelta(days=1)).isoformat(),
            },
        )
        self.assertEqual(
            self.e.post(path, {"accept": result.data["id"]}).status_code, 403
        )
        self.assertEqual(
            self.c.post(path, {"accept": result.data["id"]}).status_code, 200
        )
        self.assertEqual(Application.objects.get().status, "interview_scheduled")

    def test_preferences(self):
        path = "/api/me/"
        fields = dict(
            salary=30000,
            maximum=45000,
            period="year",
            currency="CHF",
            start="2027-01-03",
            permits=["DE", "CH"],
            distance=12,
            education="Test",
            years=3,
            training="IT",
            portfolio="https://example.org/",
            relocate=True,
        )
        self.assertEqual(
            self.c.patch(path, dict(preferences=fields), format="json").data[
                "preferences"
            ],
            fields,
        )
        for obj in [
            dict(maximum=10000),
            dict(start="2026-02-31"),
            dict(permits=["XX"]),
        ]:
            self.assertEqual(
                self.c.patch(path, dict(preferences=obj), format="json").status_code,
                400,
            )

    def test_work_preferences_clear_and_round_trip(self):
        path = "/api/me/"
        fields = dict(salary=30000, maximum=45000, currency="CHF", period="year",
                      hours=32, start="2026-10-25", permits=["AT", "CH"], relocate=True)
        self.assertEqual(self.c.patch(path, {"preferences": fields}, format="json").status_code, 200)
        self.assertEqual(self.c.get(path).data["preferences"], fields)
        self.assertEqual(self.c.patch(path, {"preferences": {"salary": None, "maximum": None,
                         "hours": None, "start": None, "permits": [], "relocate": False}},
                         format="json").status_code, 200)
        self.assertEqual(self.c.get(path).data["preferences"],
                         {"currency": "CHF", "period": "year", "permits": [], "relocate": False})
        self.assertEqual(self.c.patch(path, {"preferences": {"hours": 0}}, format="json").status_code, 400)

    def test_extended_profile_fields_round_trip(self):
        path = "/api/me/"
        fields = dict(first_name="Ana", last_name="Example", phone="+491234567",
                      current="QA", education="University", training="IT", licence="B",
                      portfolio="https://example.org/", years=0, distance=12,
                      cities=["Berlin", "Bonn"], interests=["QA"])
        data = {"employment": "internship", "preferences": fields}
        self.assertEqual(self.c.patch(path, data, format="json").status_code, 200)
        result = self.c.get(path).data
        self.assertEqual(result["employment"], "internship")
        self.assertEqual(result["preferences"], fields)
        self.assertEqual(self.c.patch(path, {"preferences":{"phone":"", "portfolio":"", "years":None, "cities":[]}}, format="json").status_code, 200)
        result = self.c.get(path).data["preferences"]
        self.assertEqual(result["phone"], "")
        self.assertEqual(result["portfolio"], "")
        self.assertNotIn("years", result)
        self.assertEqual(result["cities"], [])

    def test_profile(self):
        self.users[0].refresh_from_db()
        result = self.c.patch(
            "/api/me/",
            dict(
                role="employer",
                preferences={
                    "languages": ["DE"],
                    "skills": ["Java"],
                    "hours": 35,
                    "currency": "CHF",
                    "salary": 85000,
                },
            ),
            format="json",
        )
        self.assertEqual(result.data["role"], "candidate")
        self.assertEqual(
            self.c.get("/api/export/").data["profile"]["preferences"]["hours"], 35
        )
        Profile.objects.filter(user=self.users[0]).update(adult=False)
        self.users[0].refresh_from_db()
        self.assertEqual(
            self.c.patch(
                "/api/me/", dict(visibility="visible"), format="json"
            ).status_code,
            403,
        )
        self.assertEqual(
            self.c.post(self.base + "apply/", {"consent": True}).status_code, 403
        )

    def test_media(self):
        with (
            tempfile.TemporaryDirectory() as tmp,
            override_settings(MEDIA_ROOT=Path(tmp)),
        ):
            f = Path(tmp) / "test.mp4"
            subprocess.run(
                [
                    "ffmpeg",
                    "-v",
                    "error",
                    "-f",
                    "lavfi",
                    "-i",
                    "testsrc2=size=128x192:rate=24",
                    "-t",
                    "1",
                    "-c:v",
                    "libx264",
                    str(f),
                ],
                check=True,
            )
            res = self.e.post(
                "/api/assets/",
                dict(kind="job", file=SimpleUploadedFile("clip.mp4", f.read_bytes())),
            )
            pk = res.data["id"]
            with patch("jobs.tasks.scan"):
                process(pk)
            self.assertEqual(Asset.objects.get().state, "ready")
            url = f"/api/assets/{pk}/index.m3u8"
            self.assertEqual(self.c.get(url).status_code, 403)
            self.e.post(f"/api/assets/{pk}/approve/", dict(consent=True), format="json")
            self.assertEqual(
                self.e.post(
                    "/api/jobs/", {**self.data, "videos": [pk]}, format="json"
                ).status_code,
                201,
            )
            self.assertEqual(
                b"".join(self.c.get(url).streaming_content).count(b"STREAM-INF"), 2
            )
            other = self.c.post(
                "/api/assets/",
                dict(kind="cv", file=SimpleUploadedFile("x.pdf", b"%PDF-unsafe")),
            )
            with patch("jobs.tasks.scan", side_effect=RuntimeError()):
                process(other.data["id"])
            self.assertEqual(Asset.objects.get(kind="cv").state, "quarantine")

    def test_company_content(self):
        path = f"/api/companies/{self.org.pk}/content/"
        form = {
            "description": "Studio days",
            "benefits": ["Transit", "Transit"],
            "approved": False,
            "name": "Rename",
        }
        self.assertEqual(self.c.patch(path, form, format="json").status_code, 403)
        self.assertEqual(self.out.patch(path, form, format="json").status_code, 404)
        Membership.objects.create(user=self.users[2], company=self.org, owner=False)
        self.assertEqual(self.out.patch(path, form, format="json").status_code, 404)
        self.assertEqual(self.e.patch(path, form, format="json").status_code, 200)
        result = self.c.get("/api/jobs/").data[0]["organization"]
        self.assertEqual(result["description"], "Studio days")
        self.assertEqual(result["benefits"], ["Transit"])
        self.assertEqual(result["name"], self.org.name)
        self.assertNotIn("owner", result)

    def test_deck_revocation(self):
        path = self.base + "candidates/"
        Profile.objects.filter(user=self.users[0]).update(visibility="anonymous")
        card = self.e.get(path).data[0]
        self.assertFalse(card["requested"])
        self.assertIsNone(card["city"])
        for expected in [201, 200]:
            self.assertEqual(
                self.e.post(path, {"alias": card["alias"]}).status_code, expected
            )
        self.assertTrue(self.e.get(path).data[0]["requested"])
        Profile.objects.filter(user=self.users[0]).update(visibility="private")
        self.assertEqual(self.e.post(path, {"alias": card["alias"]}).status_code, 404)
        self.assertEqual(self.e.get(path).data, [])
        Membership.objects.filter(user=self.users[1]).delete()
        self.assertEqual(self.e.get(path).status_code, 404)
        self.assertEqual(self.e.post(path, {"alias": card["alias"]}).status_code, 404)

    def test_requests(self):
        path = self.base + "candidates/"
        self.assertEqual(self.e.get(path).data, [])
        Profile.objects.filter(user=self.users[0]).update(visibility="anonymous")
        card = self.e.get(path).data[0]
        self.assertIsNone(card["profession"])
        self.assertEqual(self.out.get(path).status_code, 404)
        self.assertEqual(self.e.post(path, {"alias": card["alias"]}).status_code, 201)
        req = self.c.get("/api/requests/").data[0]["id"]
        self.assertEqual(
            self.c.post(
                f"/api/requests/{req}/accept/", {"consent": True}, format="json"
            ).data["status"],
            "match",
        )
        self.assertTrue(Application.objects.get().anonymous)

    def test_availability_controls_invitations(self):
        path = self.base + "candidates/"
        self.assertEqual(self.c.patch("/api/me/", {"visibility": "visible", "availability": "open"}, format="json").status_code, 200)
        card = self.e.get(path).data[0]
        self.assertEqual(self.e.post(path, {"alias": card["alias"]}).status_code, 201)
        req = self.c.get("/api/requests/").data[0]["id"]
        self.assertEqual(self.c.patch("/api/me/", {"availability": "unavailable"}, format="json").status_code, 200)
        self.assertEqual(self.e.get(path).data, [])
        self.assertEqual(self.c.get("/api/requests/").data, [])
        self.assertEqual(self.e.post(path, {"alias": card["alias"]}).status_code, 404)
        self.assertEqual(self.c.post(f"/api/requests/{req}/accept/", {"consent": True}, format="json").status_code, 403)
        self.assertEqual(self.c.patch("/api/me/", {"availability": "active"}, format="json").status_code, 200)
        self.assertEqual(self.c.get("/api/requests/").data[0]["id"], req)

    def test_reservations(self):
        path = self.base + "shifts/"
        data = dict(
            starts=now() + timedelta(days=1),
            ends=now() + timedelta(days=1, hours=4),
            capacity=1,
            direct=True,
        )
        self.assertEqual(self.out.post(path, data, format="json").status_code, 403)
        pk = self.e.post(path, data, format="json").data["id"]
        url = f"/api/shifts/{pk}/reserve/"
        self.assertEqual(
            self.c.post(url, {"consent": True}, format="json").status_code, 201
        )
        self.assertEqual(
            self.c.post(url, {"consent": True}, format="json").status_code, 200
        )
        Profile.objects.filter(user=self.users[2]).update(role="candidate")
        self.assertEqual(
            self.out.post(url, {"consent": True}, format="json").status_code, 409
        )
        self.c.delete(url)
        self.assertEqual(
            self.out.post(url, {"consent": True}, format="json").status_code, 201
        )

    def test_reviewed_shift_capacity_and_scope(self):
        path = self.base + "shifts/"
        slot = self.e.post(path, {"starts":now()+timedelta(days=2),
            "ends":now()+timedelta(days=2,hours=2),"capacity":1,"direct":False}, format="json").data["id"]
        reserve = f"/api/shifts/{slot}/reserve/"
        requests = f"/api/shifts/{slot}/requests/"
        self.submit()
        Profile.objects.filter(user=self.users[2]).update(role="candidate")
        Application.objects.create(job=self.j,candidate=self.users[2],anonymous=False,snapshot={})
        for client in (self.c,self.out):
            self.assertEqual(client.post(reserve,{"consent":True},format="json").status_code,201)
        rows=self.e.get(requests).data
        self.assertEqual(len(rows),2)
        self.assertEqual(rows[0]["profession"], "Barista")
        self.assertIsNone(rows[1]["profession"])
        self.assertNotIn("email",rows[0])
        self.assertEqual(self.c.get(requests).status_code,403)
        self.assertEqual(self.e.post(requests,{"reservation":rows[0]["id"],"action":"confirm","consent":True},format="json").status_code,200)
        self.assertEqual(self.e.post(requests,{"reservation":rows[1]["id"],"action":"confirm","consent":True},format="json").status_code,409)
        self.assertTrue(self.c.get(path).data[0]["confirmed"])
        self.assertEqual(self.c.get(path).data[0]["occupied"],1)
        self.c.delete(reserve)
        self.assertEqual(self.e.post(requests,{"reservation":rows[1]["id"],"action":"confirm","consent":True},format="json").status_code,200)

    def test_templates(self):
        path = f"/api/companies/{self.org.pk}/templates/"
        self.assertEqual(
            self.e.post(path, dict(title="Hi", text="Hello")).status_code, 201
        )
        self.assertEqual(self.e.get(path).data[0]["text"], "Hello")
        self.assertEqual(self.out.get(path).status_code, 404)
        self.assertFalse(
            self.c.post(
                "/api/support/", dict(subject="Issue", body="Example", resolved=True)
            ).data["resolved"]
        )
        self.assertEqual(self.e.get("/api/support/").data, [])

    def test_company_profile_locations_and_verification(self):
        path = f"/api/companies/{self.org.pk}/"
        payload = {"description": "About", "benefits": ["Transit"],
                   "locations": ["Berlin", "Vienna", "berlin"], "approved": False}
        self.assertEqual(self.e.patch(path + "content/", payload, format="json").status_code, 200)
        page = self.c.get(path)
        self.assertEqual(page.status_code, 200)
        self.assertEqual(page.data["locations"], ["Berlin", "Vienna"])
        self.assertTrue(page.data["approved"])
        self.assertEqual(self.out.patch(path + "content/", payload, format="json").status_code, 404)
        for kwargs in ({"publish": now() + timedelta(days=1)},
                       {"expires": now() - timedelta(seconds=1)}, {"suspended": True}):
            Job.objects.create(company=self.org, title="Hidden", **kwargs)
        page = self.c.get(path).data
        self.assertEqual([j["id"] for j in page["jobs"]], [self.j.pk])
        self.assertEqual(self.c.post(path + "follow/").status_code, 200)
        self.assertEqual(self.c.get(path).data["followers"], 1)
        self.assertEqual(self.c.post(path + "block/").status_code, 200)
        self.assertEqual(self.c.get(path).status_code, 404)
        self.assertEqual(self.org.followers.count(), 0)
        self.c.post(path + "block/", {"enabled": False}, format="json")
        Company.objects.filter(pk=self.org.pk).update(approved=False)
        self.assertEqual(self.c.get(path).status_code, 404)
        self.assertEqual(self.c.get("/api/jobs/").data, [])
        self.assertFalse(self.e.get("/api/companies/").data[0]["approved"])

    def test_support_ticket_response_and_isolation(self):
        result = self.c.post("/api/support/", {"subject": "Login", "body": "Help", "response": "Fake", "resolved": True}, format="json")
        self.assertEqual(result.status_code, 201)
        self.assertFalse(result.data["resolved"])
        self.assertEqual(result.data["response"], "")
        from .models import Ticket
        Ticket.objects.filter(pk=result.data["id"]).update(response="Checked", resolved=True)
        self.assertEqual(self.e.get("/api/support/").data, [])
        self.assertEqual(self.c.get("/api/support/").data[0]["response"], "Checked")
        self.assertTrue(self.c.get("/api/support/").data[0]["resolved"])
        self.assertEqual(self.c.post("/api/support/", {"subject": "x", "body": "x" * 4001}, format="json").status_code, 400)

    def test_primary_video_order_and_revocation(self):
        def clip(user, approved=True):
            return Asset.objects.create(owner=user, kind="job", state="ready",
                                        approved=approved, file="fixture.mp4")
        a, b = [clip(self.users[1]) for _ in range(2)]
        other = clip(self.users[2])
        ids = [str(b.pk), str(a.pk)]
        response = self.e.post("/api/jobs/", {**self.data, "videos": ids}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["videos"], ids)
        pk = response.data["id"]
        path = f"/api/jobs/{pk}/manage/"
        self.assertEqual(self.e.patch(path, {"videos": [str(other.pk)]}, format="json").status_code, 400)
        self.assertEqual(self.e.patch(path, {"videos": [ids[0], ids[0]]}, format="json").status_code, 400)
        self.assertEqual(self.out.patch(path, {"videos": ids}, format="json").status_code, 404)
        self.assertEqual(self.e.patch(path, {"videos": ids[::-1]}, format="json").data["videos"], ids[::-1])
        self.assertEqual(self.c.get("/api/jobs/", {"job": pk}).data[0]["videos"], ids[::-1])
        self.assertEqual(self.e.post(f"/api/assets/{a.pk}/approve/", {"consent": False}, format="json").status_code, 204)
        self.assertEqual(self.c.get("/api/jobs/", {"job": pk}).data[0]["videos"], [str(b.pk)])
        self.e.post(f"/api/assets/{a.pk}/approve/", {"consent": True}, format="json")
        self.assertEqual(self.c.get("/api/jobs/", {"job": pk}).data[0]["videos"], [str(b.pk)])

    def test_vacancy_management_owner_scope_and_close(self):
        path = self.base + "manage/"
        self.assertEqual(self.c.patch(path, {"title": "No"}, format="json").status_code, 403)
        self.assertEqual(self.out.patch(path, {"title": "No"}, format="json").status_code, 404)
        Membership.objects.create(user=self.users[2], company=self.org, owner=False)
        self.assertEqual(self.out.patch(path, {"title": "No"}, format="json").status_code, 404)
        receipt = self.e.patch(path, {"title": "Updated", "description": "New description"}, format="json")
        self.assertEqual(receipt.status_code, 200, receipt.data)
        self.assertEqual(receipt.data["publication_state"], "live")
        self.assertEqual(self.c.get("/api/jobs/").data[0]["title"], "Updated")
        app = self.submit()
        self.assertEqual(self.e.patch(path, {"close": True}, format="json").status_code, 400)
        receipt = self.e.patch(path, {"close": True, "consent": True}, format="json")
        self.assertEqual(receipt.status_code, 200, receipt.data)
        self.assertEqual(receipt.data["publication_state"], "closed")
        self.assertEqual(self.c.get("/api/jobs/").data, [])
        self.assertEqual(self.c.post(self.base + "apply/", {"consent":True}, format="json").status_code, 404)
        self.assertEqual(len(self.e.get("/api/applications/").data), 1)
        self.assertEqual(self.e.get(app + "messages/").status_code, 200)
        self.assertEqual(self.e.patch(path, {"close": True, "consent": True}, format="json").status_code, 200)

    def test_company_insights(self):
        company = f"/api/companies/{self.org.pk}/"
        self.c.post(company + "follow/")
        self.assertEqual(self.c.get(company).data["followers"], 1)
        for _ in range(2):
            self.c.post(self.base + "view/")
        self.submit()
        self.assertEqual(self.out.get(company + "analytics/").status_code, 404)
        item = self.e.get(company + "analytics/").data[0]
        self.assertEqual((item["unique_views"], item["applications"]), (1, 1))
        self.c.post(company + "block/")
        self.assertEqual(self.c.get(company).status_code, 404)

    def test_my_shifts_and_closed_booking_cancellation(self):
        from .models import Shift, Reservation
        slot = Shift.objects.create(job=self.j, starts=now()+timedelta(days=1),
            ends=now()+timedelta(days=2), capacity=1, direct=True)
        path = f"/api/shifts/{slot.pk}/reserve/"
        index = "/api/shifts/mine/"
        self.assertEqual(self.c.post(path, {"consent":True},format="json").status_code,201)
        self.assertEqual(self.e.get(index).status_code,403)
        self.assertEqual(self.c.get(index).data[0]["company"],self.org.name)
        self.j.suspended=True
        self.j.save()
        self.assertIsNone(self.c.get(index).data[0]["job"])
        for _ in range(2):
            self.assertEqual(self.c.delete(path).status_code,204)
        self.assertFalse(Reservation.objects.filter(shift=slot).exists())
        self.assertEqual(self.c.get(index).data,[])

    def test_compare_published_employers(self):
        url = "/api/salary-comparison/?currency=EUR&period=hour&employment=part&title=Barista&compare=1"
        def add(company, **extra):
            Job.objects.create(**{**self.data, "company":company, **extra})
        second = Company.objects.create(name="Studio",approved=True)
        add(self.org)
        add(second, period="year")
        add(second, currency="CHF")
        add(second, employment="full")
        add(second, suspended=True)
        add(second, expires=now()-timedelta(days=1))
        self.assertEqual(self.c.get(url).data,[])
        add(second, salary=20)
        result=self.c.get(url)
        self.assertEqual([x["salary"] for x in result.data],[20,19,19])
        self.assertNotIn("company_id",result.data[0])
        self.assertIn("no-store",result["Cache-Control"])
        self.users[0].profile.blocked.add(second)
        self.assertEqual(self.c.get(url).data,[])

    def test_comparison(self):
        url = "/api/salary-comparison/?currency=EUR&period=hour&employment=part&title=Barista"
        self.assertEqual(self.c.get(url).data[0]["salary"], 19)
        self.assertEqual(self.c.get(url.replace("EUR", "CHF")).data, [])
        self.c.post(self.base + "skip/")
        self.assertFalse(self.c.get("/api/jobs/").data)
        self.c.post("/api/reset/", dict(consent=True), format="json")
        self.assertTrue(self.c.get("/api/jobs/").data)

    def test_ats_export(self):
        Profile.objects.filter(user=self.users[0]).update(
            preferences={"skills": ["Python"]}
        )
        path = self.submit(anonymous=True)
        self.assertEqual(self.e.get(path + "export/").status_code, 404)
        self.assertEqual(self.e.get("/api/applications/?skill=Python").data, [])
        self.c.post(path + "reveal/", {"consent": True}, format="json")
        self.assertEqual(len(self.e.get("/api/applications/?skill=python").data), 1)
        self.assertEqual(self.e.get(path + "export/").status_code, 200)
        self.assertEqual(self.out.get(path + "export/").status_code, 404)
        self.e.post(path + "shortlist/")
        self.e.post(path + "shortlist/")
        self.assertEqual(
            [x["status"] for x in self.c.get("/api/notifications/").data],
            ["shortlist", "submitted"],
        )
        self.c.post(path + "withdrawn/")
        self.assertEqual(self.e.get(path + "export/").status_code, 404)

    def test_inbox_cursor(self):
        jobs = Job.objects.bulk_create(
            [Job(company=self.org, title=str(i)) for i in range(104)]
        )
        Application.objects.bulk_create(
            [
                Application(candidate=self.users[0], job=j, snapshot={}, anonymous=True)
                for j in jobs
            ]
        )
        path = "/api/applications/"
        first = self.e.get(path).data
        self.assertEqual(len(first), 100)
        self.submit()
        page = path + "?before=" + str(first[-1]["id"])
        rest = self.e.get(page).data
        self.assertEqual(len(rest), 4)
        self.assertEqual(len({x["id"] for x in first + rest}), 104)
        self.assertEqual(self.out.get(page).data, [])
        self.assertEqual(self.c.get(path + "?limit=101").status_code, 400)
        self.c.post(f"/api/companies/{self.org.pk}/block/")
        self.assertEqual(self.e.get(page).data, [])

    def test_identity_consent(self):
        self.c.patch("/api/me/", {"visibility": "anonymous"}, format="json")
        self.users[0].refresh_from_db()
        for value in [False, "true", None]:
            self.assertEqual(
                self.c.post(
                    self.base + "apply/",
                    {"consent": True, "share_identity": value},
                    format="json",
                ).status_code,
                403 if value is not None else 400,
            )
        path = self.submit(share_identity=True)
        self.c.post(path + "messages/", {"kind": "chat", "text": "private"})
        self.c.post(path + "withdrawn/")
        self.assertEqual(self.e.get(path + "messages/").data, [])

    def test_interview_clock(self):
        path = self.submit() + "messages/"
        when = (now() + timedelta(days=1)).replace(microsecond=0)
        data = {
            "text": "Call",
            "kind": "interview",
            "starts": when.replace(tzinfo=None).isoformat(),
        }
        self.assertEqual(self.e.post(path, data).status_code, 400)
        data["starts"] = when.isoformat()
        self.assertEqual(self.e.post(path, {**data, "kind": "chat"}).status_code, 400)
        for expected in [200, 409]:
            proposal = self.e.post(path, data)
            self.assertEqual(
                self.c.post(path, {"accept": proposal.data["id"]}).status_code, expected
            )
        self.assertEqual(len(self.c.get("/api/calendar/").data), 1)

    def test_calendar(self):
        path = self.submit() + "messages/"
        result = self.e.post(
            path,
            {
                "text": "private\r\nSUMMARY:spoof",
                "kind": "interview",
                "starts": (now() + timedelta(days=1)).isoformat(),
            },
        )
        self.assertEqual(self.c.get("/api/calendar/").data, [])
        self.c.post(path, {"accept": result.data["id"]})
        self.assertEqual(self.out.get("/api/calendar/").data, [])
        file = self.c.get("/api/calendar/?download=ics").content
        self.assertEqual(file.count(b"BEGIN:VEVENT"), 1)
        self.assertNotIn(b"spoof", file)
        single = f"/api/calendar/?download=ics&interview={result.data['id']}"
        self.assertEqual(self.c.get(single).content, file)
        self.assertEqual(self.out.get(single).status_code, 404)
        self.assertEqual(self.c.get("/api/calendar/?download=ics&interview=invalid").status_code, 400)


@override_settings(SANDBOX=True)
class Sandbox(TestCase):
    def test_pair_isolation(self):
        from django.core.management import call_command

        cache.clear()
        call_command("demo")
        c, d = APIClient(), APIClient()
        for client in (c, d):
            self.assertEqual(
                client.post("/api/demo/", {"role": "candidate"}).status_code, 200
            )
        j = c.get("/api/jobs/").data[0]
        call_command("demo")
        self.assertEqual(
            d.post(f"/api/jobs/{j['id']}/apply/", {"consent": True}).status_code, 404
        )
        self.assertEqual(
            c.post(f"/api/jobs/{j['id']}/apply/", {"consent": True}).status_code, 201
        )
        c.post("/api/demo/", {"role": "employer"})
        d.post("/api/demo/", {"role": "employer"})
        self.assertEqual(len(c.get("/api/applications/").data), 1)
        self.assertEqual(d.get("/api/applications/").data, [])
        self.assertEqual(d.post("/api/auth/register/", {}).status_code, 403)


@override_settings(
    CHANNEL_LAYERS={"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}
)
class SocketSessions(TransactionTestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="socket")
        self.client.force_login(self.user)
        self.cookie = self.client.cookies["sessionid"].value

    async def test_socket_revocation(self):
        from channels.layers import get_channel_layer
        from channels.testing import WebsocketCommunicator
        from config.asgi import application
        from asgiref.sync import sync_to_async

        headers = [(b"origin", b"http://localhost")]
        anon = WebsocketCommunicator(application, "/ws/", headers=headers)
        self.assertFalse((await anon.connect())[0])
        await anon.disconnect()
        ws = WebsocketCommunicator(
            application,
            "/ws/",
            headers=headers + [(b"cookie", ("sessionid=" + self.cookie).encode())],
        )
        self.assertTrue((await ws.connect())[0])
        group = f"user.{self.user.pk}"
        await get_channel_layer().group_send(group, {"type": "refresh"})
        self.assertEqual(await ws.receive_json_from(), {"refresh": True})
        await sync_to_async(self.client.logout)()
        await get_channel_layer().group_send(group, {"type": "refresh"})
        self.assertEqual(
            await ws.receive_output(), {"type": "websocket.close", "code": 4401}
        )
        await ws.disconnect()


class Contention(TransactionTestCase):
    def test_capacity_race(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Barrier
        from django.db import connection, connections
        from .models import Shift, Reservation

        if connection.vendor != "postgresql":
            self.skipTest("Row locks require PostgreSQL")
        company = Company.objects.create(approved=True, name="Capacity")
        slot = Shift.objects.create(
            job=Job.objects.create(company=company, title="Shift"),
            starts=now() + timedelta(days=1),
            ends=now() + timedelta(days=2),
            capacity=1,
            direct=True,
        )
        people = [User.objects.create_user(username=f"race-{i}") for i in range(2)]
        for person in people:
            Profile.objects.create(user=person, role="candidate", adult=True)
        barrier = Barrier(2, timeout=10)

        def reserve(user):
            try:
                client = APIClient()
                client.force_authenticate(user=user)
                barrier.wait()
                return client.post(
                    f"/api/shifts/{slot.pk}/reserve/", {"consent": True}, format="json"
                ).status_code
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(reserve, people)), [201, 409])
        self.assertEqual(
            Reservation.objects.filter(shift=slot, confirmed=True).count(), 1
        )



    def test_reviewed_shift_capacity_race(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Barrier
        from django.db import connection, connections
        from .models import Shift, Reservation

        if connection.vendor != "postgresql":
            self.skipTest("Row locks require PostgreSQL")
        company = Company.objects.create(approved=True, name="Reviewed capacity")
        job = Job.objects.create(company=company, title="Reviewed shift")
        slot = Shift.objects.create(
            job=job,
            starts=now() + timedelta(days=1),
            ends=now() + timedelta(days=2),
            capacity=1,
            direct=False,
        )
        decisions = []
        for i in range(2):
            employer = User.objects.create_user(username=f"reviewer-{i}")
            Profile.objects.create(user=employer, role="employer", adult=True)
            Membership.objects.create(user=employer, company=company)
            candidate = User.objects.create_user(username=f"applicant-{i}")
            Profile.objects.create(user=candidate, role="candidate", adult=True)
            Application.objects.create(
                job=job, candidate=candidate, anonymous=False, snapshot={}
            )
            client = APIClient()
            client.force_authenticate(user=candidate)
            response = client.post(
                f"/api/shifts/{slot.pk}/reserve/", {"consent": True}, format="json"
            )
            self.assertEqual(response.status_code, 201)
            self.assertFalse(response.data["confirmed"])
            reservation = Reservation.objects.get(shift=slot, candidate=candidate)
            decisions.append((employer, reservation.pk))

        barrier = Barrier(2, timeout=10)

        def confirm(decision):
            employer, reservation = decision
            try:
                client = APIClient()
                client.force_authenticate(user=employer)
                barrier.wait()
                return client.post(
                    f"/api/shifts/{slot.pk}/requests/",
                    {"reservation": reservation, "action": "confirm", "consent": True},
                    format="json",
                ).status_code
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(confirm, decisions)), [200, 409])
        self.assertEqual(
            list(slot.reservation_set.order_by("confirmed").values_list("confirmed", flat=True)),
            [False, True],
        )


@override_settings(
    IDENTITY_ORIGIN="https://controlled.example.invalid",
    EMAIL_HOST="smtp.example.invalid",
    IDENTITY_RECIPIENTS={"mail@example.invalid"},
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"],
    CACHES={"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}},
)
class Mailbox(TransactionTestCase):
    def setUp(self):
        cache.clear()
        self.c = APIClient()
        self.request = "/api/identity/request/"
        self.complete = "/api/identity/complete/"
        self.email = "mail@example.invalid"
        self.data = dict(
            purpose="verify",
            password="Local-Synthetic-Only74!",
            age="adult",
            consent=True,
            role="candidate",
        )
        from .tasks import deliver_link

        self.eager = patch("jobs.tasks.deliver_link.delay", new=deliver_link.run)
        self.eager.start()
        self.addCleanup(self.eager.stop)

    def send(self, purpose):
        from django.core import mail

        result = self.c.post(
            self.request, dict(email=self.email, purpose=purpose), format="json"
        )
        self.assertEqual(result.status_code, 202)
        self.assertEqual(mail.outbox[-1].to, [self.email])
        return (
            mail.outbox[-1]
            .body.split(settings.IDENTITY_ORIGIN + "/#" + purpose + "=")[1]
            .split()[0]
        )

    def test_mailbox(self):
        from .models import Device
        from django.core import mail

        self.assertEqual(
            APIClient(enforce_csrf_checks=True).post(self.request, {}).status_code, 403
        )
        self.assertEqual(
            self.c.post(
                "/api/auth/register/", dict(self.data, email=self.email), format="json"
            ).status_code,
            403,
        )
        token = self.send("verify")
        self.send("verify")
        self.assertEqual(len(mail.outbox), 1)
        self.assertFalse(User.objects.filter(username=self.email).exists())
        form = dict(self.data, token=token)
        for override in [
            dict(token="bad"),
            dict(consent=False),
            dict(password="1234"),
            dict(purpose="reset"),
        ]:
            self.assertEqual(
                self.c.post(
                    self.complete, {**form, **override}, format="json"
                ).status_code,
                400,
            )
        self.assertEqual(
            self.c.post(self.complete, form, format="json").status_code, 204
        )
        self.assertEqual(self.c.get("/api/me/").data["email"], self.email)
        self.assertEqual(
            self.c.post(self.complete, form, format="json").status_code, 400
        )
        user = User.objects.get(username=self.email)
        Device.objects.create(user=user, digest="old")
        token = self.send("reset")
        data = dict(purpose="reset", token=token, password="Different-only-47!")
        other = APIClient()
        self.assertEqual(
            other.post(self.complete, data, format="json").status_code, 204
        )
        self.assertEqual(
            other.post(self.complete, data, format="json").status_code, 400
        )
        self.assertFalse(Device.objects.filter(user=user).exists())
        self.assertEqual(self.c.get("/api/me/").status_code, 403)
        user.refresh_from_db()
        self.assertTrue(user.check_password(data["password"]))

    def test_mail_boundaries(self):
        from django.core import mail

        for email in (self.email, "outside@example.invalid"):
            result = self.c.post(
                self.request, dict(email=email, purpose="reset"), format="json"
            )
            self.assertEqual(result.data, {"accepted": True})
        self.assertEqual(len(mail.outbox), 0)
        token = self.send("verify")
        with self.settings(SANDBOX=True):
            self.assertEqual(
                self.c.post(
                    self.complete, dict(self.data, token=token), format="json"
                ).status_code,
                403,
            )
            self.assertEqual(
                self.c.post(self.request, {}, format="json").status_code, 403
            )
        cache.clear()
        self.assertEqual(
            self.c.post(
                self.complete, dict(self.data, token=token), format="json"
            ).status_code,
            400,
        )

    @override_settings(
        DEV=False,
        SANDBOX=False,
        PUBLIC_ENROLLMENT=True,
        IDENTITY_ORIGIN="https://videojob.smarbiz.sbs",
        IDENTITY_RECIPIENTS=set(),
        DEFAULT_FROM_EMAIL="verify@videojob.smarbiz.sbs",
        EMAIL_SENDER_VERIFIED=True,
        EMAIL_HOST_USER="synthetic-mail-user",
        EMAIL_HOST_PASSWORD="synthetic-mail-password",
        ENROLLMENT_POLICY_VERSION="public-test-1",
        LEGAL_APPROVED_VERSION="public-test-1",
        ENROLLMENT_PRIVACY_URL="https://videojob.smarbiz.sbs/privacy/",
        ENROLLMENT_TERMS_URL="https://videojob.smarbiz.sbs/terms/",
    )
    def test_public_enrollment(self):
        from .tasks import deliver_public_link
        from django.core import mail

        for unsafe in (
            {"EMAIL_SENDER_VERIFIED": False},
            {"EMAIL_HOST_USER": "", "EMAIL_HOST_PASSWORD": ""},
            {"EMAIL_USE_SSL": False, "EMAIL_USE_TLS": False},
        ):
            with self.settings(**unsafe):
                self.assertFalse(self.c.get("/api/identity/options/").data["email_links"])
        with self.settings(ENROLLMENT_TERMS_URL=""):
            self.assertFalse(self.c.get("/api/identity/options/").data["email_links"])
        with self.settings(LEGAL_APPROVED_VERSION=""):
            self.assertFalse(self.c.get("/api/identity/options/").data["email_links"])
        policy = self.c.get("/api/identity/options/").data["policy"]
        self.assertEqual(policy["version"], "public-test-1")
        with patch("jobs.tasks.deliver_public_link.delay", side_effect=deliver_public_link.run) as task:
            token = self.send("verify")
            self.send("verify")
        self.assertEqual(len(mail.outbox), 1)
        task.assert_called_once()
        self.assertNotIn(self.email, str(task.call_args))

        form = dict(self.data, token=token, policy_version=policy["version"])
        for edits in (
            {"policy_version": "obsolete"},
            {"role": "employer", "age": "16-17"},
        ):
            self.assertEqual(
                self.c.post(self.complete, {**form, **edits}, format="json").status_code,
                400,
            )
        self.assertEqual(self.c.post(self.complete, form, format="json").status_code, 204)
        self.assertEqual(Profile.objects.get(user__email=self.email).consent_version, policy["version"])
        self.assertEqual(self.c.post(self.complete, form, format="json").status_code, 400)
        from .models import Audit

        self.assertEqual(set(Audit.objects.filter(
            actor__email=self.email, reference=policy["version"],
        ).values_list("action", flat=True)), {"terms.accepted", "privacy.acknowledged"})
        with self.settings(ENROLLMENT_POLICY_VERSION="public-test-2", LEGAL_APPROVED_VERSION="public-test-2"):
            for _ in range(2):
                result = self.c.post("/api/identity/policy/", {
                    "consent": True, "policy_version": "public-test-2", "language": "en"
                }, format="json")
                self.assertEqual(result.status_code, 204)
            self.assertEqual(Audit.objects.filter(
                actor__email=self.email, reference="public-test-2", reason="en",
            ).count(), 2)

        candidate = User.objects.get(email=self.email)
        vacancy = Job.objects.create(
            company=Company.objects.create(name="Synthetic employer"),
            title="Confidential role", description="Synthetic", city="Berlin",
            country="DE", employment="full",
        )
        application = Application.objects.create(job=vacancy, candidate=candidate, snapshot={}, anonymous=False)
        event = Event.objects.create(application=application, status="match")
        from .tasks import deliver_application_mail

        with self.settings(ENROLLMENT_POLICY_VERSION="public-test-2", LEGAL_APPROVED_VERSION="public-test-2"):
            deliver_application_mail.run(event.pk)
            self.assertEqual(len(mail.outbox), 1)
            self.assertEqual(self.c.post("/api/privacy/", {
                "action": "application_mail", "enabled": True,
            }, format="json").status_code, 200)
            deliver_application_mail.run(event.pk)
            deliver_application_mail.run(event.pk)
            self.assertEqual(len(mail.outbox), 2)
            self.assertEqual(mail.outbox[-1].subject, "VideoJob · Application update")
            self.assertNotIn(vacancy.title, mail.outbox[-1].body)

        with patch("jobs.tasks.deliver_public_link.delay", side_effect=deliver_public_link.run):
            reset = self.send("reset")
        self.assertEqual(
            self.c.post(
                self.complete,
                {"token": reset, "purpose": "reset", "password": "Replacement-94-password!"},
                format="json",
            ).status_code,
            204,
        )

    @override_settings(EMAIL_HOST="smtp.resend.com")
    def test_resend_free_capacity_and_notice_reservation(self):
        from .identity import reserve_resend_capacity
        from django.utils.timezone import now

        for _ in range(20):
            self.assertTrue(reserve_resend_capacity(notice=True))
        self.assertFalse(reserve_resend_capacity(notice=True))
        for _ in range(70):
            self.assertTrue(reserve_resend_capacity())
        self.assertFalse(reserve_resend_capacity())
        cache.clear()
        cache.set(f"mail-budget.monthly.{now().date():%Y-%m}", 2699, 3600)
        self.assertTrue(reserve_resend_capacity())
        self.assertFalse(reserve_resend_capacity())
