from django.test import TestCase

from . import test_hiring
from .models import Asset, Membership


class TeamTests(TestCase):
    setUp = test_hiring.HiringTests.setUp
    user = test_hiring.HiringTests.user
    application = test_hiring.HiringTests.application
    api = test_hiring.HiringTests.api

    def test_collaboration(self):
        path = self.api() + "collaboration/"
        recruit, other = self.user("other", False)
        self.assertEqual(self.c.get(path).status_code, 403)
        self.assertEqual(other.get(path).status_code, 404)
        membership = Membership.objects.create(company=self.org, user=recruit)
        d = dict(version=0, text="Discuss portfolio")
        row = self.e.post(path, d).data["revisions"][0]
        self.assertEqual(other.post(path, d).status_code, 409)
        updated = other.post(path, dict(version=row["id"], text="Discuss skills"))
        self.assertEqual([x["mine"] for x in updated.data["revisions"]], [True, False])
        self.assertNotContains(self.c.get("/api/applications/"), d["text"])
        self.assertNotContains(self.e.get(self.api() + "export/"), d["text"])
        membership.delete()
        self.assertEqual(other.get(path).status_code, 404)
        self.app.candidate.profile.blocked.add(self.org)
        self.assertEqual(self.e.get(path).status_code, 404)

    def test_collaboration_revocation(self):
        document = Asset.objects.create(
            owner=self.app.candidate, kind="cv", approved=True, state="ready"
        )
        self.app.documents.add(document)
        path = self.api() + "collaboration/"
        target = path + "?document=" + str(document.pk)
        d = dict(version=0, text="Check project")
        self.assertEqual(self.e.post(target, d).status_code, 200)
        self.assertEqual(self.e.get(path).data["revisions"], [])
        self.assertEqual(self.c.post(self.api() + "revoke/", {"asset": str(document.pk)}).status_code, 204)
        self.assertEqual(self.e.get(target).status_code, 404)
        self.assertEqual(self.e.post(target, d).status_code, 404)
        self.app.anonymous = True
        self.app.save()
        self.assertEqual(self.e.get(path).status_code, 404)

    def test_costs(self):
        path = f"/api/jobs/{self.job.pk}/costs/"
        recruit, other = self.user("other", False)
        d = dict(version=0, amount="12.01", currency="EUR")
        self.assertEqual(other.get(path).status_code, 404)
        self.assertEqual(self.c.get(path).status_code, 403)
        Membership.objects.create(company=self.org, user=recruit)
        self.assertEqual(other.post(path, d).status_code, 403)
        self.assertEqual(self.e.post(path, dict(d, amount="-1")).status_code, 400)
        self.assertEqual(self.e.post(path, d).data["average"], "12.01")
        self.assertEqual(self.e.post(path, d).status_code, 409)
        second, _ = self.application("another")
        self.assertEqual(other.get(path).data["average"], "6.01")
        second.delete()
        self.app.delete()
        self.assertIsNone(self.e.get(path).data["average"])
