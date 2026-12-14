from hashlib import sha256
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse

from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils.timezone import now
from rest_framework.test import APIClient

from . import test_hiring
from .auth import digest
from .models import Attendance, Device, Programme, PushDelivery
from .push import dispatch_interview_push


@override_settings(SANDBOX=False, IDENTITY_ORIGIN="https://videojob.example.com")
class IntegrationTests(TestCase):
    user = test_hiring.HiringTests.user
    application = test_hiring.HiringTests.application
    api = test_hiring.HiringTests.api
    proposal = test_hiring.HiringTests.proposal

    def setUp(self):
        cache.clear()
        test_hiring.HiringTests.setUp(self)

    def test_oauth_link_signin_and_single_use_callback(self):
        prefix = "/api/identity/providers/"
        user = self.app.candidate
        user.set_password("Existing account password")
        user.save()
        verifier = "v" * 64
        binding = sha256(verifier.encode()).hexdigest()

        def finish(client, body):
            start = client.post(prefix, {**body, "provider": "google", "binding": binding}, format="json")
            self.assertEqual(start.status_code, 200, start.data)
            state = parse_qs(urlparse(start.data["url"]).query)["state"][0]
            callback = APIClient().get(prefix + "google/callback/", {"state": state, "code": "authorized"})
            self.assertEqual(callback.status_code, 302)
            parsed = urlparse(callback["Location"])
            code = parse_qs(parsed.query or parsed.fragment)["federation"][0]
            url = prefix + "finish/"
            self.assertEqual(client.post(url, {"code": code, "verifier": "x"*64}).status_code, 403)
            data = {"code": code, "verifier": verifier}
            result = client.post(url, data, format="json")
            self.assertEqual(result.status_code, 200, result.data)
            self.assertEqual(client.post(url, data, format="json").status_code, 403)
            return result.data

        cache.clear()
        with patch.dict("os.environ", {"VJ_LOGIN_GOOGLE_ID": "id", "VJ_LOGIN_GOOGLE_SECRET": "secret"}), \
                patch("jobs.provider_login.subject", return_value="a" * 64):
            self.assertTrue(finish(self.c, {"password": "Existing account password"})["linked"])
            visitor = APIClient()
            token = finish(visitor, {"device": True})["token"]
            visitor.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
            self.assertEqual(visitor.get("/api/me/").status_code, 200)

    def test_interview_push_requires_opt_in_and_deduplicates(self):
        from datetime import timedelta

        self.start = now() + timedelta(minutes=10)
        proposal = self.proposal(self.e)
        self.assertEqual(self.c.post(self.msg, {"accept": proposal}).status_code, 200)
        device = Device.objects.create(user=self.app.candidate, digest=digest(b"example"))
        mobile = APIClient()
        mobile.force_authenticate(user=self.app.candidate, token=device)
        url = "/api/hiring/push/"
        data = {"token": "ExpoPushToken[abcdefghijklmnopqrst]", "language": "en", "consent": True}
        with patch.dict("os.environ", {"VJ_EXPO_PUSH_ACCESS": "test-key"}), \
                patch("jobs.push.expo", return_value={"status": "ok", "id": "test-receipt"}) as provider:
            self.assertFalse(mobile.get(url).data["enabled"])
            dispatch_interview_push()
            provider.assert_not_called()
            self.assertTrue(mobile.post(url, data, format="json").data["enabled"])
            dispatch_interview_push()
            dispatch_interview_push()
            provider.assert_called_once()
            payload = provider.call_args.args[1]
            self.assertEqual(payload["body"], "You have an upcoming interview.")
            self.assertNotIn("Private interview details", str(payload))
            self.assertEqual(PushDelivery.objects.get().meeting_id, proposal)
            self.assertFalse(mobile.delete(url).data["enabled"])
            self.assertFalse(PushDelivery.objects.exists())

    def test_ats_pull_is_consent_bound_and_emits_stable_tombstone(self):
        managed = f"/api/companies/{self.org.pk}/ats-connection/"
        consent = self.api() + "ats-consent/"
        self.app.candidate.email = "allowed@example.invalid"
        self.app.candidate.save()
        access = self.e.post(managed, {"destination": "Recruitment system", "consent": True}, format="json")
        self.assertEqual(access.status_code, 201)
        integration = APIClient()
        integration.credentials(HTTP_AUTHORIZATION="Bearer " + access.data["token"])
        feed = "/api/ats/feed/"
        self.assertEqual(integration.get(feed).data["records"], [])
        grant = self.c.get(consent).data
        self.assertTrue(self.c.post(consent, {**grant, "consent": True}, format="json").data["shared"])
        records = integration.get(feed).data["records"]
        self.assertEqual(records[0]["email"], "allowed@example.invalid")
        self.assertEqual(integration.get(feed).data["records"], records)
        self.app.candidate.profile.blocked.add(self.org)
        self.assertEqual(integration.get(feed).data["records"], [{"action": "delete", "reference": records[0]["reference"]}])
        self.e.delete(managed)
        self.assertEqual(integration.get(feed).status_code, 404)

    def test_live_room_restricts_signaling_and_removes_banned_viewer(self):
        from datetime import timedelta

        fair = Programme.objects.create(company=self.org, kind="fair", title="Fair", published=True,
                                        starts=now()-timedelta(minutes=1), ends=now()+timedelta(hours=1), capacity=20)
        event = Programme.objects.create(company=self.org, kind="live", title="Booth", published=True, fair=fair,
                                         starts=fair.starts, ends=fair.ends, capacity=8)
        path = f"/api/programmes/{event.pk}/live/"
        self.assertEqual(self.c.get(f"/api/programmes/{fair.pk}/agenda/").data["sessions"][0]["id"], event.pk)
        self.assertEqual(self.c.post(path + "ticket/", {"consent": True}, format="json").status_code, 403)
        Attendance.objects.create(candidate=self.app.candidate.profile, event=fair)
        Attendance.objects.create(candidate=self.app.candidate.profile, event=event)

        def join(user):
            device = Device.objects.create(user=user, digest=digest(str(user.pk).encode()))
            client = APIClient()
            client.force_authenticate(user=user, token=device)
            ticket = client.post(path + "ticket/", {"consent": True}, format="json")
            self.assertEqual(ticket.status_code, 200, ticket.data)
            room = APIClient()
            room.credentials(HTTP_AUTHORIZATION="Live " + ticket.data["token"])
            self.assertEqual(room.post(path + "signals/", {"action": "join"}).status_code, 200)
            return room

        host, viewer = join(self.owner), join(self.app.candidate)
        peer = host.post(path + "signals/", {"action": "pulse"}).data["peers"][0]
        self.assertEqual(host.post(path + "signals/", {"action": "offer", "peer": peer, "sdp": "v=0\r\n"},
                                   format="json").status_code, 200)
        incoming = viewer.post(path + "signals/", {"action": "pulse"}).data["messages"]
        self.assertEqual(incoming[0]["type"], "offer")
        self.assertEqual(host.post(path + "signals/", {"action": "ban", "peer": peer}).status_code, 200)
        self.assertEqual(viewer.post(path + "signals/", {"action": "pulse"}).status_code, 403)
