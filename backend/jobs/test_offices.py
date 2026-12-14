from django.test import TestCase
from . import test_hiring
from .models import Membership, Job, Application


class OfficePermissions(TestCase):
    setUp = test_hiring.HiringTests.setUp
    user = test_hiring.HiringTests.user
    application = test_hiring.HiringTests.application
    api = test_hiring.HiringTests.api

    def test_office_permissions(self):
        self.org.locations=["Köln","Berlin"]
        self.org.save()
        member, client=self.user("recruiter",False)
        grant=Membership.objects.create(user=member,company=self.org)
        another=Job.objects.create(company=self.org,title="Developer",city="Berlin",country="DE")
        other=Application.objects.create(candidate=self.app.candidate,job=another,anonymous=False,snapshot={})
        self.assertEqual(client.get(self.api(other)+"messages/").status_code,200)
        self.assertEqual(self.e.post("/api/team/",dict(action="scope",company=self.org.pk,id=grant.pk,offices=["Köln"]),format="json").status_code,200)
        self.assertEqual([j["id"] for j in client.get("/api/jobs/").data],[self.job.pk])
        self.assertEqual(client.get(self.api(other)+"messages/").status_code,404)
        self.assertEqual(client.get(self.api()+"messages/").status_code,200)
        self.assertEqual(client.get(f"/api/jobs/{another.pk}/candidates/").status_code,404)
        self.assertEqual(client.get(f"/api/jobs/{another.pk}/costs/").status_code,404)
        self.assertEqual([j["id"] for j in client.get(f"/api/companies/{self.org.pk}/analytics/").data],[self.job.pk])
        self.assertEqual(self.e.post("/api/team/",dict(action="scope",company=self.org.pk,id=grant.pk,offices=[]),format="json").status_code,200)
        self.assertEqual(client.get("/api/jobs/").data,[])
        self.assertEqual(self.e.post("/api/team/",dict(action="scope",company=self.org.pk,id=grant.pk,offices=None),format="json").status_code,200)
        self.assertEqual(len(client.get("/api/jobs/").data),2)

    def test_same_city_offices_do_not_share_recruiter_access(self):
        self.org.locations = ["Berlin Mitte", "Berlin Süd"]
        self.org.save(update_fields=["locations"])
        self.job.city = "Berlin"
        self.job.office = "Berlin Mitte"
        self.job.save(update_fields=["city", "office"])
        other = Job.objects.create(company=self.org, city="Berlin", office="Berlin Süd", title="Different office")
        member, client = self.user("office-recruiter", False)
        grant = Membership.objects.create(user=member, company=self.org)
        result = self.e.post("/api/team/", {
            "action": "scope", "company": self.org.pk, "id": grant.pk, "offices": ["Berlin Mitte"],
        }, format="json")
        self.assertEqual(result.status_code, 200)
        self.assertEqual([j["id"] for j in client.get("/api/jobs/").data], [self.job.pk])
        self.assertEqual(client.get(f"/api/jobs/{other.pk}/candidates/").status_code, 404)
