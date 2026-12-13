from types import SimpleNamespace
from django.contrib import admin
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from . import test_hiring
from .models import IdentityCheck, User, ProviderLink
from .federation import issuer


@override_settings(DEV=True, SANDBOX=False, IDENTITY_FIXTURE_KEY="testing."*5,
                   PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class IdentityTests(TestCase):
    setUp = test_hiring.HiringTests.setUp
    user = test_hiring.HiringTests.user
    application = test_hiring.HiringTests.application
    api = test_hiring.HiringTests.api
    url = "/api/identity/fixture/"

    def challenge(self, client, provider, sub="synthetic"):
        data = {"provider": provider, "password": "local"}
        res = client.post(self.url, dict(data, action="start"))
        claim = dict(provider=provider, sub=sub, challenge=res.data["challenge"])
        return dict(data, action="finish", proof=issuer().sign_object(claim))

    def test_links(self):
        u = self.app.candidate
        u.set_password("local")
        u.save()
        other, thief = self.user("different")
        other.set_password("local")
        other.save()
        for provider in ["apple", "google"]:
            visitor = APIClient()
            self.assertEqual(visitor.post(self.url, self.challenge(visitor, provider)).status_code, 403)
            data = self.challenge(self.c, provider)
            self.assertEqual(thief.post(self.url, data).status_code, 403)
            self.assertEqual(self.c.post(self.url, dict(data, password="wrong")).status_code, 403)
            self.assertEqual(self.c.post(self.url, data).status_code, 200)
            self.assertEqual(self.c.post(self.url, data).status_code, 403)
            self.assertEqual(thief.post(self.url, self.challenge(thief, provider)).status_code, 400)
            login_data = self.challenge(visitor, provider)
            self.assertEqual(visitor.post(self.url, dict(login_data, proof="invalid")).status_code, 400)
            self.assertTrue(visitor.post(self.url, login_data).data["signed_in"])
            self.assertEqual(visitor.session["_auth_user_id"], str(u.pk))
            self.c.post(self.url, dict(data, action="unlink"))
            visitor = APIClient()
            self.assertEqual(visitor.post(self.url, self.challenge(visitor, provider)).status_code, 403)
        self.assertFalse(ProviderLink.objects.exists())

    def test_badges(self):
        p = self.app.candidate.profile
        p.visibility = "visible"
        p.save()
        url = f"/api/jobs/{self.job.pk}/candidates/"
        self.assertEqual(self.c.post(self.url, {"action":"verify"}).status_code, 400)
        self.assertEqual(self.c.post(self.url, {"action":"request","consent":True},format="json").data["state"], "pending")
        reviewer = admin.site._registry[IdentityCheck]
        request = SimpleNamespace(user=User.objects.create_superuser("operator"))
        reviewer.verify(request, IdentityCheck.objects.all())
        self.assertTrue(self.e.get(url).data[0]["verified_fixture"])
        p.visibility = "anonymous"
        p.save()
        self.assertNotIn("verified_fixture",self.e.get(url).data[0])
        p.visibility = "visible"
        p.save()
        reviewer.revoke(request, IdentityCheck.objects.all())
        self.assertNotIn("verified_fixture",self.e.get(url).data[0])
        self.assertEqual(self.c.get(self.url).data["state"],"revoked")
        self.c.post(self.url, {"action":"request","consent":True},format="json")
        self.c.post(self.url, {"action":"withdraw","consent":True},format="json")
        reviewer.verify(request, IdentityCheck.objects.all())
        self.assertEqual(self.c.get(self.url).data["state"],"revoked")

    def test_boundaries(self):
        self.assertEqual(self.e.get(self.url).status_code,403)
        self.assertEqual(APIClient(enforce_csrf_checks=True).post(self.url, {"action":"start","provider":"apple"}).status_code,403)
        for override in [{"DEV":False},{"SANDBOX":True},{"IDENTITY_FIXTURE_KEY":""}]:
            with self.settings(**override):
                self.assertEqual(self.c.get(self.url).status_code,403)
