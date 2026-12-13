from datetime import timedelta

from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils.timezone import now
from rest_framework.test import APIClient

from .models import Device, Profile


class DeviceDemo(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient(enforce_csrf_checks=True)

    def issue(self, role="candidate", token=None):
        csrf = self.client.get("/api/csrf/").json()["csrf"]
        self.client.credentials(
            HTTP_X_CSRFTOKEN=csrf,
            **({"HTTP_AUTHORIZATION": "Bearer " + token} if token else {}),
        )
        return self.client.post(
            "/api/demo/", {"role": role, "device": True}, format="json"
        )

    @override_settings(SANDBOX=False)
    def test_device_disabled(self):
        self.assertEqual(self.issue().status_code, 404)
        self.assertFalse(Device.objects.exists())

    @override_settings(SANDBOX=True)
    def test_device_pair(self):
        self.assertEqual(
            self.client.post(
                "/api/demo/", {"role": "candidate", "device": True}, format="json"
            ).status_code,
            403,
        )
        result = self.issue()
        self.assertIn("no-store", result["Cache-Control"])
        first = result.data["token"]
        pair = Device.objects.get().user.profile.sandbox
        self.assertTrue(pair)
        second = self.issue("employer", first).data["token"]
        self.assertEqual(Device.objects.get().user.profile.sandbox, pair)
        self.assertEqual(Device.objects.get().user.profile.role, "employer")
        self.assertEqual(self.client.get("/api/me/").status_code, 403)
        self.client.credentials(HTTP_AUTHORIZATION="Bearer " + second)
        self.assertEqual(self.client.get("/api/me/").data["role"], "employer")
        self.issue()
        self.assertEqual(Profile.objects.values("sandbox").distinct().count(), 2)
        Device.objects.update(created=now() - timedelta(days=2))
        self.client.credentials(HTTP_AUTHORIZATION="Bearer " + second)
        self.assertEqual(self.client.get("/api/me/").status_code, 403)

    @override_settings(SANDBOX=True)
    def test_browser_can_restart_after_pair_cleanup(self):
        from django.core.management import call_command

        def enter(role):
            csrf = self.client.get("/api/csrf/").json()["csrf"]
            return self.client.post("/api/demo/", {"role": role}, format="json",
                                    HTTP_X_CSRFTOKEN=csrf)

        self.assertEqual(enter("candidate").status_code, 200)
        previous = self.client.session["pair"]
        Profile.objects.filter(sandbox=previous).update(created=now() - timedelta(hours=4))
        call_command("clean_demo")
        self.client.raise_request_exception = False
        for role in ["employer", "candidate"]:
            response = enter(role)
            self.assertEqual((response.status_code, response["Content-Type"]),
                             (200, "application/json"))
            self.assertEqual(self.client.get("/api/me/").json()["role"], role)
            self.assertNotEqual(self.client.session["pair"], previous)
