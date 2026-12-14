from io import StringIO
from unittest.mock import patch

from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils.timezone import now
from datetime import timedelta
from rest_framework.test import APIClient

from .models import Company, Job, Profile, User
from .store_review import REVIEW_ACCOUNTS, REVIEW_TENANT


class StoreReview(TestCase):
    @override_settings(SANDBOX=True)
    def test_only_review_credentials_can_enter_a_dedicated_tenant(self):
        candidate_password = "test-review-only-candidate-9wW2pRf0"
        employer_password = "test-review-only-employer-1E7yDTqP"
        with patch("sys.stdin", StringIO(
            '{"candidate":"' + candidate_password + '","employer":"' + employer_password + '"}'
        )), patch("jobs.management.commands.provision_store_review.attach_study"):
            call_command("provision_store_review", stdout=StringIO())
        public = Company.objects.create(name="Outside tenant", approved=True)
        Job.objects.create(company=public, title="Outside vacancy", city="Berlin", country="DE", employment="full")
        outsider = User.objects.create_user(username="outsider@example.com", password=candidate_password)
        Profile.objects.create(user=outsider, adult=True, role="candidate", consent_version="test")

        client = APIClient(enforce_csrf_checks=True)
        csrf = client.get("/api/csrf/").json()["csrf"]
        credentials = {"email": REVIEW_ACCOUNTS["candidate"], "password": candidate_password, "device": True}
        self.assertEqual(client.post("/api/auth/login/", {**credentials, "email": outsider.username}, HTTP_X_CSRFTOKEN=csrf).status_code, 403)
        self.assertEqual(client.post("/api/auth/login/", credentials).status_code, 403)
        signed_in = client.post("/api/auth/login/", credentials, HTTP_X_CSRFTOKEN=csrf)
        self.assertEqual(signed_in.status_code, 200)
        headers = {"HTTP_AUTHORIZATION": "Bearer " + signed_in.json()["token"]}
        feed = client.get("/api/jobs/", **headers).json()
        self.assertEqual({job["title"] for job in feed}, {"Motion Designer", "Barista", "Product Designer"})

        Profile.objects.filter(sandbox=REVIEW_TENANT).update(created=now() - timedelta(days=1))
        call_command("clean_demo")
        self.assertEqual(Profile.objects.filter(sandbox=REVIEW_TENANT).count(), 2)
