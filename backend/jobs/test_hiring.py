import hmac
import json
import os
import time
from datetime import timedelta
from unittest.mock import patch

from django.test import TestCase, override_settings
from django.utils.timezone import now
from rest_framework.test import APIClient

from .models import (
    Application,
    Company,
    Job,
    Membership,
    Profile,
    User,
    Event,
    Shift,
)


class HiringTests(TestCase):
    def setUp(self):
        self.org = Company.objects.create(approved=True, name="Design")
        self.job = Job.objects.create(
            company=self.org, title="Design lead", country="DE", city="Köln"
        )
        self.owner, self.e = self.user("team", False)
        Membership.objects.create(company=self.org, user=self.owner, owner=True)
        self.app, self.c = self.application("user")
        self.msg = self.api() + "messages/"
        self.start = now().replace(microsecond=0) + timedelta(hours=2)
        self.endpoint = f"/api/hiring/{self.app.pk}/"

    def api(self, app=None):
        return f"/api/applications/{(app or self.app).pk}/"

    def user(self, label, candidate=True):
        u = User.objects.create_user(username=label)
        Profile.objects.create(
            user=u, role="candidate" if candidate else "employer", adult=True
        )
        client = APIClient()
        client.force_authenticate(user=u)
        return u, client

    def application(self, label):
        candidate, client = self.user(label)
        a = Application.objects.create(
            job=self.job, candidate=candidate, snapshot={}, anonymous=False
        )
        return a, client

    def proposal(self, client, minutes=45, offset=0, app=None):
        result = client.post(
            self.api(app) + "messages/",
            {
                "kind": "interview",
                "starts": (self.start + timedelta(minutes=offset)).isoformat(),
                "meeting": "video",
                "minutes": minutes,
                "text": "Private interview details",
            },
            format="json",
        )
        self.assertEqual(result.status_code, 201, result.data)
        return result.data["id"]

    def test_overlap_host_cancel_and_reminders(self):
        second, client = self.application("second")
        proposal = self.proposal(self.e)
        self.assertEqual(self.c.post(self.msg, {"accept": proposal}).status_code, 200)
        meeting = self.proposal(client, offset=40, app=second)
        other = self.api(second) + "messages/"
        self.assertEqual(self.e.post(other, {"accept": meeting}).status_code, 409)
        reminders = "/api/hiring/reminders/"
        self.assertEqual(self.e.get(reminders).data["due"][0]["id"], proposal)
        self.assertEqual(client.get(reminders).data["due"], [])
        ics = "/api/calendar/?download=ics"
        file = self.c.get(ics).content
        self.assertIn(b"DTEND:", file)
        self.assertIn(b"BEGIN:VALARM", file)
        self.assertIn(f"UID:interview-{proposal}@videojob.smarbiz.sbs".encode(), file)
        self.assertIn(b"CALSCALE:GREGORIAN", file)
        self.assertEqual(self.c.get(ics).content, file)
        self.assertNotIn(b"Private", file)
        self.assertEqual(
            self.c.patch(reminders, {"enabled": False}, format="json").data["due"], []
        )
        self.assertNotIn(b"BEGIN:VALARM", self.c.get(ics).content)
        self.assertEqual(self.c.post(self.msg, {"cancel": proposal}).status_code, 200)
        self.assertEqual(self.e.get(reminders).data["due"], [])
        self.assertEqual(self.e.post(other, {"accept": meeting}).status_code, 200)
        self.assertEqual(self.e.get(reminders).data["due"][0]["id"], meeting)
        self.assertEqual(self.c.get("/api/calendar/").data, [])
        client.post(self.api(second) + "withdrawn/")
        self.assertEqual(self.e.get(reminders).data["due"], [])

    def test_calendar_subscription_rotation_cancellation_and_revocation(self):
        from urllib.parse import urlparse

        route = "/api/calendar/subscription/"
        anonymous = APIClient()
        proposal = self.proposal(self.e)
        self.assertEqual(self.c.post(self.msg, {"accept": proposal}).status_code, 200)

        def create():
            response = self.c.post(route, {"consent": True}, format="json")
            self.assertEqual(response.status_code, 201)
            return urlparse(response.data["url"]).path

        old = create()
        active = create()
        self.assertNotEqual(old, active)
        self.assertEqual(anonymous.get(old).status_code, 404)
        feed = anonymous.get(active)
        self.assertIn(f"UID:interview-{proposal}@videojob.smarbiz.sbs".encode(), feed.content)
        self.assertNotIn(b"Private interview details", feed.content)
        self.assertNotIn("url", self.c.get(route).data)
        self.assertEqual(self.c.post(self.msg, {"cancel": proposal}).status_code, 200)
        self.assertNotIn(b"BEGIN:VEVENT", anonymous.get(active).content)
        self.assertEqual(self.c.delete(route).status_code, 200)
        self.assertEqual(anonymous.get(active).status_code, 404)

    def test_touching_times_and_shift_conflict(self):
        for offset, result in [(0, 200), (44, 409), (45, 200)]:
            meeting = self.proposal(self.c, offset=offset)
            self.assertEqual(
                self.e.post(self.msg, {"accept": meeting}).status_code, result
            )
        slot = Shift.objects.create(
            job=self.job,
            starts=self.start,
            ends=self.start + timedelta(hours=1),
            capacity=2,
            direct=True,
        )
        self.assertEqual(
            self.c.post(
                f"/api/shifts/{slot.pk}/reserve/", {"consent": True}, format="json"
            ).status_code,
            409,
        )

    def test_invalid_duration_and_recruiter_revoke(self):
        self.assertEqual(
            self.e.post(
                self.msg,
                {
                    "kind": "interview",
                    "text": "Call",
                    "starts": self.start.isoformat(),
                    "minutes": 999,
                },
            ).status_code,
            400,
        )
        meeting = self.proposal(self.e)
        Membership.objects.all().delete()
        self.assertEqual(self.c.post(self.msg, {"accept": meeting}).status_code, 404)

    def post(self, client, action, **data):
        return client.post(
            self.endpoint, {"action": action, "consent": True, **data}, format="json"
        )

    def draft(self):
        self.assertEqual(self.e.post(self.api() + "offer/").status_code, 200)
        agreement = self.post(
            self.e, "draft", terms="{company} – {position} · {city}"
        ).data["agreement"]
        self.assertEqual(agreement["terms"], "Design – Design lead · Köln")
        return {"reference": str(agreement["reference"]), "digest": agreement["digest"]}

    def test_delivery_is_version_bound(self):
        identity = self.draft()
        self.assertEqual(self.e.post(self.api() + "hired/").status_code, 403)
        self.assertEqual(self.c.get(self.endpoint).data["agreement"], None)
        self.assertEqual(self.c.get(self.endpoint + "copy/").status_code, 403)
        self.assertEqual(self.e.get(self.endpoint + "copy/").json()["digest"], identity["digest"])
        self.assertEqual(self.c.get("/api/export/").data["hiring"]["agreements"], [])
        self.assertEqual(self.post(self.c, "deliver", **identity).status_code, 403)
        self.assertEqual(self.post(self.e, "deliver", **identity).status_code, 200)
        self.assertEqual(
            self.c.get(self.endpoint).data["agreement"]["digest"], identity["digest"]
        )
        copy = self.c.get(self.endpoint + "copy/")
        self.assertEqual(copy.status_code, 200)
        self.assertEqual(copy["Cache-Control"], "private, no-store")
        self.assertEqual(copy.json()["terms"], "Design – Design lead · Köln")
        self.assertEqual(copy.json()["digest"], identity["digest"])
        self.assertEqual(self.post(self.c, "acknowledge", **identity).status_code, 200)
        self.assertEqual(self.post(self.c, "authorize", **identity).status_code, 403)
        self.assertEqual(self.e.post(self.api() + "signed/").status_code, 403)
        self.assertEqual(self.e.post(self.api() + "offer/").status_code, 403)
        self.assertEqual(self.post(self.e, "void", **identity).status_code, 200)
        self.assertEqual(
            self.post(self.e, "draft", terms="Another version").status_code, 200
        )
        self.assertEqual(self.post(self.e, "deliver", **identity).status_code, 403)
        other, outsider = self.user("other", False)
        Membership.objects.create(company=self.org, user=other)
        self.assertEqual(outsider.get(self.endpoint).status_code, 404)
        self.c.post(self.api() + "withdrawn/")
        self.assertEqual(self.e.get(self.endpoint).status_code, 404)

    def test_agreement_pdf_preserves_version_and_private_access(self):
        from io import BytesIO
        from pypdf import PdfReader

        identity = self.draft()
        pdf_url = self.endpoint + "agreements/" + identity["reference"] + ".pdf"
        self.assertEqual(self.c.get(pdf_url).status_code, 403)
        self.assertEqual(self.post(self.e, "deliver", **identity).status_code, 200)
        response = self.c.get(pdf_url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "application/pdf")
        self.assertEqual(response["Cache-Control"], "private, no-store")
        self.assertIn(identity["reference"], response["Content-Disposition"])
        pdf = PdfReader(BytesIO(response.content))
        self.assertIn("Design – Design lead · Köln", pdf.pages[0].extract_text())
        self.assertEqual(pdf.attachments["terms-utf8.txt"], ["Design – Design lead · Köln".encode()])

        other, outsider = self.user("outside-pdf", False)
        Membership.objects.create(company=self.org, user=other)
        self.assertEqual(outsider.get(pdf_url).status_code, 404)
        self.assertEqual(self.post(self.e, "void", **identity).status_code, 200)
        self.assertEqual(self.post(self.e, "draft", terms="New active terms").status_code, 200)
        self.assertEqual(self.c.get(pdf_url).status_code, 404)
        self.assertEqual(self.e.get(pdf_url).status_code, 404)

    @override_settings(SANDBOX=False)
    @patch.dict(
        os.environ,
        {"VJ_SIGNATURE_CALLBACK_KEY": "test" * 10, "VJ_SIGNATURE_COUNTRIES": "DE",
         "VJ_SIGNATURE_HOSTS": "sign.example.invalid"},
    )
    def test_verified_signature_and_private_feedback(self):
        ident = self.draft()
        self.post(self.e, "deliver", **ident)
        self.post(self.c, "acknowledge", **ident)
        self.post(self.c, "authorize", **ident)
        self.assertEqual(self.post(self.e, "link", envelope="external-1",
                                   signing_url="https://elsewhere.example.invalid/flow", **ident).status_code, 403)
        self.assertEqual(
            self.post(self.e, "link", envelope="external-1", signing_url="https://sign.example.invalid/flow",
                      **ident).status_code, 200
        )
        self.assertEqual(self.c.get(self.endpoint).data["agreement"]["signing_url"], "https://sign.example.invalid/flow")

        def callback(key, age=0, evidence="1" * 64):
            data = json.dumps(
                {
                    **ident,
                    "envelope": "external-1",
                    "evidence_digest": evidence,
                    "result": "signed",
                }
            ).encode()
            stamp = str(int(time.time()) - age)
            proof = hmac.new(
                key.encode(), stamp.encode() + b"." + data, "sha256"
            ).hexdigest()
            return (
                APIClient()
                .post(
                    "/api/hiring/signatures/",
                    data,
                    content_type="application/json",
                    HTTP_X_VIDEOJOB_TIME=stamp,
                    HTTP_X_VIDEOJOB_SIGNATURE=proof,
                )
                .status_code
            )

        self.assertEqual(callback("invalid"), 403)
        self.assertEqual(callback("test" * 10, 500), 403)
        self.assertEqual(callback("test" * 10), 204)
        self.assertEqual(callback("test" * 10), 204)
        self.assertEqual(callback("test" * 10, evidence="2" * 64), 403)
        self.assertEqual(Event.objects.filter(status="signed").count(), 1)
        self.assertEqual(self.e.post(self.api() + "hired/").status_code, 200)
        feedback = self.endpoint + "feedback/"
        data = {
            "score": 4,
            "comment": "Private",
            "availability": "unavailable",
            "consent": True,
        }
        self.assertEqual(self.e.post(feedback, data, format="json").status_code, 403)
        self.assertEqual(self.c.post(feedback, data, format="json").status_code, 204)
        self.assertEqual(self.c.post(feedback, data, format="json").status_code, 409)
        self.assertEqual(self.c.get("/api/me/").data["availability"], "unavailable")
        self.assertNotIn(b"Private", self.e.get(self.endpoint).content)
        self.assertNotIn(b"Private", self.e.get("/api/export/").content)

    @override_settings(DEV=True)
    def test_push_optout_invalid_and_replay(self):
        from .reminder_delivery import dispatch
        from unittest.mock import Mock
        endpoint = "/api/hiring/destination/"
        reminders = "/api/hiring/reminders/"
        proposal = self.proposal(self.e)
        self.c.post(self.msg, {"accept": proposal})
        self.assertEqual(self.c.get(reminders).data["push"]["receipts"], 0)
        self.c.post(endpoint, {"action": "enable"})
        for _ in range(2):
            self.assertEqual(self.c.get(reminders).data["push"]["receipts"], 1)
        self.assertFalse(self.e.get(endpoint).data["enabled"])
        self.c.post(endpoint, {"action": "disable"})
        provider = Mock()
        dispatch(self.app.candidate, provider)
        provider.deliver.assert_not_called()
        self.c.post(endpoint, {"action": "enable"})
        provider.deliver.return_value = "invalid"
        for _ in range(2):
            dispatch(self.app.candidate, provider)
        provider.deliver.assert_called_once()
        self.assertTrue(self.c.get(endpoint).data["invalid"])
        self.c.post(endpoint, {"action": "enable"})
        self.c.patch(reminders, {"enabled": False}, format="json")
        self.assertEqual(self.c.get(reminders).data["push"]["receipts"], 0)
        self.e.post(self.msg, {"cancel": proposal})
        self.c.patch(reminders, {"enabled": True}, format="json")
        self.assertEqual(self.c.get(reminders).data["push"]["receipts"], 0)

    @override_settings(DEV=False, SANDBOX=False)
    def test_push_live_disabled(self):
        self.assertEqual(self.c.post("/api/hiring/destination/", {"action":"enable"}).status_code, 403)

    def test_bilateral_rescheduling(self):
        for kind in ("phone", "video", "onsite"):
            for proposer, responder in ((self.e,self.c),(self.c,self.e)):
                data = {"kind":"interview","meeting":kind,"text":"Synthetic",
                        "starts":self.start.isoformat(),"minutes":30}
                key = proposer.post(self.msg,data,format="json").data["id"]
                self.assertEqual(responder.post(self.msg,{"accept":key}).status_code,200)
                for client in (self.e,self.c):
                    self.assertEqual([x["meeting"] for x in client.get("/api/calendar/").data],[kind])
                    self.assertEqual([x["id"] for x in client.get("/api/hiring/reminders/").data["due"]],[key])
                self.assertEqual(proposer.post(self.msg,{"cancel":key}).status_code,200)
                self.start += timedelta(hours=1)
