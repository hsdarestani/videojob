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

    def test_advice_scope(self):
        path = self.api() + "review-tools/"
        self.app.snapshot = dict(profession="Design", email="private@example.invalid",
                                 preferences={"skills": ["Figma", "Berlin"]})
        self.app.save()
        self.job.description = "Figma Berlin"
        self.job.save()
        result = self.e.get(path)
        self.assertCountEqual(result.data["terms"], ["design", "figma"])
        self.assertNotContains(result, "private@example.invalid")
        self.assertIn("no-store", result["Cache-Control"])
        self.assertEqual(self.c.get(path).status_code, 403)
        recruit, other = self.user("different", False)
        self.assertEqual(other.get(path).status_code, 404)
        self.app.refresh_from_db()
        self.assertEqual(self.app.status, "submitted")
        self.assertFalse(self.app.event_set.exists())
        self.app.anonymous = True
        self.app.save()
        self.assertEqual(self.e.get(path).status_code, 404)

    def test_connector_retry(self):
        from unittest.mock import patch
        from .ats_bridge import SyntheticReceiver
        from .models import SandboxCandidate, SandboxSubmission

        url = f"/api/companies/{self.org.pk}/ats/"
        path = self.api() + "review-tools/"
        body = {"confirm": True}
        recruit, other = self.user("different", False)
        Membership.objects.create(company=self.org, user=recruit)
        self.assertEqual(other.post(url, {"action": "connect"}).status_code, 403)
        self.assertEqual(self.e.post(path, body).status_code, 409)
        self.assertTrue(self.e.post(url, {"action": "connect"}).data["connected"])
        self.assertEqual(other.post(path, body).status_code, 403)
        self.assertEqual(self.e.post(path, {}, format="json").status_code, 400)
        send = SyntheticReceiver.upsert

        def lost_reply(receiver, **kwargs):
            send(receiver, **kwargs)
            raise TimeoutError

        with patch.object(SyntheticReceiver, "upsert", lost_reply):
            self.assertEqual(self.e.post(path, body).status_code, 503)
        first = SandboxSubmission.objects.get()
        self.assertEqual(self.e.post(path, body).data["receipt"], first.pk)
        self.e.post(self.api() + "shortlist/")
        self.assertFalse(self.e.get(path).data["current"])
        self.assertTrue(self.e.post(path, body).data["current"])
        first.refresh_from_db()
        self.assertEqual(first.status, "shortlist")
        from .models import Job, Application
        second = Application.objects.create(
            candidate=self.app.candidate, job=Job.objects.create(company=self.org),
            snapshot={}, anonymous=False,
        )
        self.assertEqual(self.e.post(self.api(second) + "review-tools/", body).status_code, 200)
        self.assertEqual(SandboxSubmission.objects.count(), 2)
        self.assertEqual(SandboxCandidate.objects.count(), 1)
        self.app.candidate.profile.blocked.add(self.org)
        self.assertEqual(self.e.post(path, body).status_code, 404)
        self.assertFalse(self.e.post(url, {"action": "disconnect"}).data["connected"])
        self.assertFalse(SandboxCandidate.objects.exists())
        self.assertFalse(SandboxSubmission.objects.exists())

    def test_connector_disabled(self):
        with self.settings(DEV=False, SANDBOX=False):
            url = f"/api/companies/{self.org.pk}/ats/"
            path = self.api() + "review-tools/"
            self.assertEqual(self.e.post(url, {"action": "connect"}).status_code, 403)
            self.assertFalse(self.e.get(path).data["fixture"])
            self.assertTrue(self.e.get(path).data["available"])
            self.assertEqual(self.e.post(path, {"confirm": True}).status_code, 403)

    def test_scoped_template_send(self):
        from .models import Audit, Company, Template

        org = Company.objects.create(approved=True)
        Membership.objects.create(company=org, user=self.owner)
        outside = Template.objects.create(company=org, title="Private", text="Other")
        path = self.api() + "messages/"
        body = {"kind": "chat", "text": "Edited", "template_id": outside.pk}
        self.assertEqual(self.e.post(path, body).status_code, 404)
        item = Template.objects.create(company=self.org, title="General", text="Hello")
        body.update(template_id=item.pk)
        self.assertEqual(self.c.post(path, body).status_code, 403)
        self.assertEqual(self.e.post(path, body).status_code, 201)
        self.assertEqual([x["text"] for x in self.c.get(path).data], ["Edited"])
        self.assertEqual(Audit.objects.get(action="ats.template.used").reference, str(item.pk))
        Membership.objects.filter(user=self.owner, company=self.org).delete()
        self.assertEqual(self.e.post(path, body).status_code, 404)

    def test_decision_receipts(self):
        from .models import Profile

        self.app.delete()
        Profile.objects.filter(role="candidate").update(profession="Design", city="Köln")
        path = f"/api/jobs/{self.job.pk}/apply/"
        apply = lambda: self.c.post(path, {"consent": True}, format="json")
        result = apply()
        self.assertEqual(result.status_code, 201, result.data)
        self.assertEqual(apply().status_code, 409)
        target = f"/api/applications/{result.data['id']}/rejected/"
        self.assertEqual(self.e.post(target).status_code, 200)
        self.assertEqual(self.e.post(target).status_code, 403)
        self.assertEqual(
            [x["status"] for x in self.c.get("/api/notifications/").data],
            ["rejected", "submitted"],
        )

    def test_video_analytics(self):
        path = f"/api/jobs/{self.job.pk}/play/"
        report = f"/api/companies/{self.org.pk}/analytics/"
        video = Asset.objects.create(owner=self.owner, kind="job", state="ready", approved=True)
        body = {"video": str(video.pk)}
        self.assertEqual(self.c.post(path, body).status_code, 404)
        self.job.videos.add(video)
        self.assertEqual(self.e.post(path, body).status_code, 403)
        self.assertEqual(self.c.post(path, body).status_code, 204)
        self.assertEqual(self.c.post(path, body).status_code, 204)
        self.c.post(f"/api/jobs/{self.job.pk}/view/")
        self.application("second")
        row = self.e.get(report).data[0]
        self.assertEqual((row["unique_views"], row["video_viewers"], row["applications"]), (1, 1, 2))
        video.approved = False
        video.save()
        self.assertEqual(self.c.post(path, body).status_code, 404)
        self.c.post("/api/reset/", {"consent": True}, format="json")
        self.assertEqual(self.e.get(report).data[0]["video_viewers"], 0)
