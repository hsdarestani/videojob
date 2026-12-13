from django.contrib.auth.models import Permission
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient
from .models import Asset, Audit, Company, Device, Job, Membership, Profile, Report, User
from .auth import digest


class OperationsTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.staff = User.objects.create_user(username="operator", is_staff=True)
        self.owner = User.objects.create_user(username="owner", password="Local-password-987")
        Profile.objects.create(user=self.owner, role="employer", adult=True)
        self.company = Company.objects.create(name="Review", approved=False)
        Membership.objects.create(user=self.owner, company=self.company, owner=True)
        self.api = APIClient()
        self.api.force_authenticate(self.owner)
        self.client.force_login(self.staff)

    def grant(self, *permissions):
        self.staff.user_permissions.add(*Permission.objects.filter(codename__in=permissions))

    def test_dashboard_links_filter_to_the_counted_rows(self):
        self.grant("view_company", "view_profile", "view_report", "view_asset", "view_ticket", "view_job")
        Company.objects.create(name="Already approved", approved=True)
        dashboard = self.client.get("/admin/operations/")
        from django.urls import reverse
        self.assertEqual(len(dashboard.context["cards"]), 6)
        for card in dashboard.context["cards"]:
            response = self.client.get(reverse(card["url"]) + "?" + card["query"])
            self.assertEqual(response.status_code, 200, card["url"])
            self.assertEqual(response.context["cl"].result_count, card["count"])

    def test_staff_operations_company_report_and_suspension(self):
        self.assertNotContains(self.client.get("/admin/operations/"), "Companies pending approval")
        self.grant("view_company", "change_company", "view_profile", "change_profile", "view_report", "change_report")
        self.assertContains(self.client.get("/admin/operations/"), "Companies pending approval")
        path = f"/admin/jobs/company/{self.company.pk}/change/"
        self.client.post(path, {"approved":"on"})
        self.company.refresh_from_db()
        self.assertFalse(self.company.approved)
        self.assertEqual(self.client.post(path, {"approved":"on","decision_reason":"Checked registry fixture"}).status_code,302)
        self.company.refresh_from_db()
        self.assertTrue(self.company.approved)
        self.assertTrue(Audit.objects.filter(action="company.approved",reason="Checked registry fixture").exists())
        payload = dict(company=self.company.pk,title="Engineer",description="Test",city="Berlin",country="DE",employment="full")
        self.assertEqual(self.api.post("/api/jobs/",payload,format="json").status_code,201)
        job = Job.objects.get(company=self.company)
        report = Report.objects.create(user=self.owner,job=job,reason="Suspicious")
        self.assertEqual(self.client.post(f"/admin/jobs/report/{report.pk}/change/",{"resolved":"on","decision_reason":"Reviewed evidence"}).status_code,302)
        report.refresh_from_db()
        self.assertTrue(report.resolved)
        self.assertEqual(self.client.post(path, {"decision_reason":"Suspend company"}).status_code,302)
        self.assertEqual(self.api.post("/api/jobs/",payload,format="json").status_code,400)
        web = APIClient()
        web.force_login(self.owner)
        Device.objects.create(user=self.owner,digest=digest(b"device-secret"))
        native = APIClient()
        native.credentials(HTTP_AUTHORIZATION="Bearer device-secret")
        self.assertEqual(native.get("/api/me/").status_code,200)
        account_path=f"/admin/jobs/profile/{self.owner.profile.pk}/change/"
        self.assertEqual(self.client.post(account_path,{"operation":"suspend","decision_reason":"Manual review"}).status_code,302)
        self.assertIn(native.get("/api/me/").status_code,(401,403))
        self.assertIn(web.get("/api/me/").status_code,(401,403))
        self.assertFalse(Device.objects.filter(user=self.owner).exists())
        self.assertEqual(self.client.post(account_path,{"operation":"restore","decision_reason":"Cleared"}).status_code,302)
        self.assertIn(web.get("/api/me/").status_code,(401,403))
        self.assertEqual(self.client.get(f"/admin/auth/user/{self.owner.pk}/change/").status_code,403)

    def test_media_review_appeal_and_no_quarantine_bypass(self):
        self.grant("view_asset","change_asset")
        asset=Asset.objects.create(owner=self.owner,kind="job",state="ready",approved=True)
        job=Job.objects.create(company=self.company,title="Test")
        job.videos.add(asset)
        path=f"/admin/jobs/asset/{asset.pk}/change/"
        self.assertEqual(self.client.post(path,{"operation":"hold","decision_reason":"Human content review"}).status_code,302)
        asset.refresh_from_db()
        self.assertEqual(asset.state,"held")
        self.assertFalse(asset.approved)
        self.assertFalse(job.videos.exists())
        self.assertEqual(self.api.post(f"/api/assets/{asset.pk}/approve/",{"consent":True},format="json").status_code,403)
        self.assertEqual(self.api.post(f"/api/assets/{asset.pk}/appeal/",{"consent":True,"reason":"Licensed content"},format="json").status_code,204)
        self.assertEqual(self.client.post(path,{"operation":"release","decision_reason":"Verified appeal"}).status_code,302)
        asset.refresh_from_db()
        self.assertEqual(asset.state,"ready")
        self.assertFalse(asset.approved)
        self.assertFalse(job.videos.exists())
        asset.state="quarantine"
        asset.save(update_fields=["state"])
        self.assertEqual(self.client.post(path,{"operation":"release","decision_reason":"Invalid release"}).status_code,200)
        asset.refresh_from_db()
        self.assertEqual(asset.state,"quarantine")
