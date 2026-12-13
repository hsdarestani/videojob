from datetime import timedelta
from django.test import TestCase
from django.utils.timezone import now
from rest_framework.test import APIClient
from .models import (
    User,
    Profile,
    Application,
    Company,
    Membership,
    Job,
    Audit,
    Programme,
    Review,
    Device,
    Talent,
    Attribution,
    ProfileVisit,
)


class Journeys(TestCase):
    def setUp(self):
        self.c, self.e, self.out = [APIClient() for _ in range(3)]
        self.users = []
        for i, client in enumerate([self.c, self.e, self.out]):
            email = f"community{i}@example.invalid"
            u = User.objects.create_user(username=email, email=email)
            Profile.objects.create(
                user=u,
                role="candidate" if not i else "employer",
                visibility="visible",
                adult=True,
                profession="QA",
                city="Berlin",
                preferences={"skills": ["Testing"], "phone": "hidden"},
                consent_version="testing",
            )
            self.users.append(u)
            client.force_authenticate(user=u)
        self.co = Company.objects.create(name="Studio", approved=True)
        Membership.objects.create(company=self.co, user=self.users[1], owner=True)
        self.j = Job.objects.create(
            company=self.co, title="QA", city="Berlin", country="DE", employment="full"
        )
        self.cid = self.co.pk

    def post(self, client, url, status=200, **data):
        result = client.post("/api/" + url + "/", data, format="json")
        self.assertEqual(result.status_code, status, getattr(result, "data", None))
        return result.data

    def test_cv_versions(self):
        pk = self.post(self.c, "cvs", action="create", title="QA", body="Version one")[
            0
        ]["id"]
        self.post(self.c, "cvs", 403, action="use", consent=True, id=pk)
        self.post(self.e, "cvs", 404, action="approve", consent=True, id=pk)
        self.post(self.c, "cvs", action="approve", consent=True, id=pk)
        self.post(self.c, "cvs", action="use", consent=True, id=pk)
        self.post(self.c, f"jobs/{self.j.pk}/apply", 201, consent=True)
        self.post(self.c, "cvs", action="delete", id=pk)
        self.assertNotIn("cv", self.c.get("/api/me/").data["preferences"])
        self.assertEqual(
            Application.objects.get().snapshot["preferences"]["cv"], "Version one"
        )

    def test_talent_and_visits(self):
        self.post(self.c, "privacy", action="visits", enabled=True)
        self.post(self.c, "network", action="join", company=self.cid, consent=True)
        path = f"/api/network/?company={self.cid}"
        self.assertEqual(self.out.get(path).status_code, 404)
        key = self.e.get(path).data[0]["card"]
        for _ in range(2):
            self.assertEqual(
                self.e.post(path, {"card": key}).data, {"skills": ["Testing"]}
            )
        self.assertEqual(len(self.c.get("/api/network/").data["visits"]), 1)
        path_alerts = "/api/notifications/?include_visits=1"
        alerts = self.c.get(path_alerts)
        self.assertEqual(alerts.status_code, 200)
        self.assertEqual(alerts["Cache-Control"], "private, no-store")
        self.assertEqual(len(alerts.data["visits"]), 1)
        self.assertEqual(alerts.data["visits"][0]["company__name"], self.co.name)
        self.assertEqual(self.out.get(path_alerts).status_code, 403)
        self.post(self.c, "privacy", action="visits", enabled=False)
        self.assertEqual(self.c.get(path_alerts).data["visits"], [])
        self.assertFalse(ProfileVisit.objects.exists())
        self.post(self.c, f"companies/{self.cid}/block")
        self.assertFalse(Talent.objects.exists())
        self.assertEqual(self.e.post(path, {"card": key}).status_code, 404)

    def test_moderated_room(self):
        dt = now()
        e = self.post(
            self.e,
            "programmes",
            201,
            company=self.cid,
            kind="fair",
            title="Design",
            description="Meet us",
            starts=dt + timedelta(days=1),
            ends=dt + timedelta(days=2),
            capacity=1,
            published=True,
        )
        self.assertFalse(e["published"])
        self.assertFalse(self.c.get("/api/programmes/").data)
        path = "programmes/" + str(e["id"])
        Programme.objects.update(published=True, starts=dt - timedelta(minutes=1))
        self.post(self.c, path, 403, action="ask", body="Who?")
        self.post(self.c, path, 204, action="register", consent=True)
        self.assertEqual(self.c.get("/api/programmes/").data[0]["occupied"], 1)
        q = self.post(self.c, path, action="ask", body="When?")[0]
        self.post(self.out, path, 404, action="answer", id=q["id"], answer="Spam")
        self.post(self.e, path, action="answer", id=q["id"], answer="Now")
        self.assertEqual(self.c.get("/api/" + path + "/").data[0]["answer"], "Now")
        self.post(self.e, path, action="ban", id=q["id"])
        self.post(self.c, path, 403, action="register", consent=True)
        self.assertEqual(self.c.get("/api/" + path + "/").status_code, 403)

    def test_review_eligibility(self):
        app = Application.objects.create(
            candidate=self.users[0],
            job=self.j,
            snapshot={},
            anonymous=False,
            status="rejected",
        )
        d = dict(
            application=app.pk, action="review", score=4, body="Quick", consent=True
        )
        self.post(self.c, "network", 403, kind="employee", **d)
        self.post(self.c, "network", kind="process", **d)
        self.assertFalse(self.c.get("/api/network/").data["reviews"])
        Review.objects.update(published=True)
        public = self.c.get("/api/network/").data["reviews"][0]
        self.assertNotIn("application_id", public)
        self.assertEqual(public["body"], "Quick")
        overview = self.c.get(f"/api/companies/{self.cid}/").data
        self.assertEqual(overview["reviews"], [{"id": public["id"], "kind": "process", "score": 4, "body": "Quick"}])
        other = Company.objects.create(name="Other", approved=True)
        self.assertEqual(self.c.get(f"/api/companies/{other.pk}/").data["reviews"], [])
        from .models import Report
        for _ in range(2):
            self.post(self.c, "network", action="flag", id=public["id"])
        self.assertEqual(Report.objects.count(), 1)
        self.post(self.c, "network", action="remove", id=Review.objects.get().pk)
        self.assertFalse(Review.objects.exists())

    def test_invite_revoke(self):
        person = self.users[2]
        token = self.post(
            self.e, "team", action="invite", company=self.cid, email=person.email
        )["token"]
        self.post(self.out, "team", 403, action="join", token=token)
        Audit.objects.create(
            actor=person, action="email.verified", reference=str(person.pk)
        )
        self.post(self.out, "team", action="join", token=token)
        self.post(self.out, "team", 404, action="join", token=token)
        other_office = Job.objects.create(company=self.co, title="QA Vienna", city="Vienna", country="AT", employment="full")
        self.assertEqual(len(self.out.get("/api/jobs/").data), 2)
        Application.objects.create(job=other_office, candidate=self.users[0], anonymous=False, snapshot={})
        self.assertEqual(len(self.out.get("/api/applications/").data), 1)
        self.assertEqual(self.out.get(f"/api/companies/{self.cid}/analytics/").status_code, 200)
        grant = Membership.objects.get(user=person)
        self.post(self.out, "team", 404, action="remove", company=self.cid, id=grant.pk)
        self.post(self.e, "team", action="remove", company=self.cid, id=grant.pk)
        self.assertFalse(self.out.get("/api/jobs/").data)
        self.assertEqual(self.out.get("/api/applications/").data, [])
        self.assertEqual(self.out.get(f"/api/companies/{self.cid}/analytics/").status_code, 404)

    def test_referral_attribution(self):
        code = self.post(self.c, "network", action="refer", job=self.j.pk)["code"]
        self.post(self.c, "network", 404, action="attribute", code=code, consent=True)
        u = User.objects.create(username="friend")
        Profile.objects.create(user=u, role="candidate", adult=True)
        Application.objects.create(
            candidate=u, job=self.j, anonymous=False, snapshot={}
        )
        self.c.force_authenticate(user=u)
        self.post(self.c, "network", action="attribute", code=code, consent=True)
        self.post(self.c, "network", 409, action="attribute", code=code, consent=True)
        self.assertEqual(Attribution.objects.count(), 1)

    def test_session_rotation(self):
        u = self.users[0]
        u.set_password("Synthetic87!")
        u.save()
        other = APIClient()
        other.force_login(u)
        Device.objects.create(user=u, digest="old")
        self.post(self.c, "privacy", 403, action="signout", password="wrong")
        self.assertTrue(Device.objects.exists())
        self.post(self.c, "privacy", 204, action="signout", password="Synthetic87!")
        self.assertFalse(Device.objects.exists())
        self.assertEqual(other.get("/api/me/").status_code, 403)

    def test_fair_and_provider(self):
        from unittest.mock import patch

        dt = now()
        d = dict(company=self.cid, title="Design", description="Meet us",
                 starts=dt + timedelta(hours=1), ends=dt + timedelta(hours=2), capacity=5)
        fair = self.post(self.e, "programmes", 201, kind="fair", **d)["id"]
        self.post(self.e, "programmes", 404, kind="live", fair=fair, **d)
        Programme.objects.update(published=True)
        booth = self.post(self.e, "programmes", 201, kind="live", fair=fair, **d)["id"]
        Programme.objects.update(published=True)
        self.post(self.c, f"programmes/{booth}", 403, action="register", consent=True)
        self.post(self.c, f"programmes/{fair}", 204, action="register", consent=True)
        self.post(self.c, f"programmes/{booth}", 204, action="register", consent=True)
        self.post(self.c, f"programmes/{fair}", 204, action="cancel")
        self.assertFalse(any(row["registered"] for row in self.c.get("/api/programmes/").data))
        Programme.objects.filter(pk=fair).update(published=False)
        self.assertEqual(self.c.get("/api/programmes/").data, [])
        with patch.dict("os.environ", VJ_COURSE_HOSTS="learn.example.com"):
            for bad in ["http://learn.example.com", "https://learn.example.com@evil.com", "https://learn.example.com:444/course"]:
                self.post(self.e, "programmes", 400, kind="course", provider=bad, **d)
            self.post(self.e, "programmes", 201, kind="course",
                      provider="https://learn.example.com/course", **d)
