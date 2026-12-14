from django.test import TestCase
from django.core.cache import cache
from rest_framework.test import APIClient

from .models import User, Profile, Company, Job, Signal


class DiscoveryTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(username="local-candidate")
        self.profile = Profile.objects.create(
            user=self.user, role="candidate", adult=True, city="Berlin"
        )
        self.api = APIClient()
        self.api.force_authenticate(self.user)
        self.company = Company.objects.create(name="Studio", approved=True)
        self.a, self.b, self.c = [
            Job.objects.create(company=self.company, employment="full",
                               title=title, city=city, country="DE",
                               lat=lat, lon=13.4, salary=pay, currency=currency)
            for title, city, lat, pay, currency in [
                ("Editor", "Berlin", 52.51, 47000, "EUR"),
                ("Developer", "Potsdam", 52.4, 69000, "EUR"),
                ("Designer", "Dresden", 51.05, 70000, "CHF"),
            ]
        ]

    def titles(self, **params):
        res = self.api.get("/api/jobs/", params)
        self.assertEqual(res.status_code, 200, res.data)
        return [r["title"] for r in res.data]

    def test_internship_and_apprenticeship_filters(self):
        from datetime import timedelta
        from django.utils.timezone import now

        def vacancy(title, employment, country, **kwargs):
            return Job.objects.create(
                company=self.company, title=title, employment=employment,
                country=country, city="Vienna" if country == "AT" else "Berlin",
                **kwargs,
            )

        vacancy("German internship", "internship", "DE")
        vacancy("Austrian internship", "internship", "AT")
        vacancy("Swiss apprenticeship", "apprenticeship", "CH")
        vacancy("German apprenticeship", "apprenticeship", "DE")
        vacancy("Future internship", "internship", "AT", publish=now() + timedelta(days=1))
        vacancy("Expired apprenticeship", "apprenticeship", "DE", expires=now() - timedelta(seconds=1))
        vacancy("Suspended internship", "internship", "AT", suspended=True)

        self.assertCountEqual(
            self.titles(employment="internship"), ["German internship", "Austrian internship"]
        )
        self.assertCountEqual(
            self.titles(employment="apprenticeship"), ["Swiss apprenticeship", "German apprenticeship"]
        )
        self.assertEqual(self.titles(employment="internship", country="AT"), ["Austrian internship"])
        self.assertEqual(self.titles(employment="apprenticeship", country="CH"), ["Swiss apprenticeship"])
        self.assertEqual(self.titles(employment="apprenticeship", country="AT"), [])
        self.profile.blocked.add(self.company)
        self.assertEqual(self.titles(employment="internship", country="AT"), [])

    def test_multiple_cities_and_nearest_first(self):
        self.assertEqual(self.titles(mode="nearby"), ["Editor"])
        result = self.api.patch("/api/me/", {"preferences": {"cities": ["Potsdam"]}}, format="json")
        self.assertEqual(result.status_code, 200, result.data)
        self.user.refresh_from_db()
        self.assertCountEqual(self.titles(mode="nearby"), ["Editor", "Developer"])
        self.assertEqual(self.titles(mode="nearby", lat=52.4, lon=13.4, radius=25),
                         ["Developer", "Editor"])
        self.assertEqual(self.api.get("/api/jobs/?mode=nearby&lat=34").status_code, 400)
        Signal.objects.create(profile=self.profile, job=self.b, kind="skip")
        self.assertEqual(self.titles(mode="nearby"), ["Editor"])
        self.profile.blocked.add(self.company)
        self.assertFalse(self.titles(mode="nearby"))

    def test_profile_order_and_neutral_order(self):
        self.profile.city = ""
        self.profile.preferences = {"salary": 50000, "currency": "EUR", "period": "year"}
        self.profile.save()
        self.assertEqual(self.titles()[0], "Developer")
        self.assertEqual(self.titles(mode="latest")[0], "Designer")
        self.assertEqual(self.titles(mode="nearby"), [])
        self.profile.preferences["interests"] = ["Editor"]
        self.profile.save()
        self.assertEqual(self.titles()[0], "Editor")

    def test_equally_ranked_vacancies_vary_employers_without_weakening_relevance(self):
        from datetime import timedelta
        from django.utils.timezone import now

        self.profile.city = ""
        self.profile.save()
        self.user.refresh_from_db()
        Job.objects.all().update(suspended=True)
        second = Company.objects.create(name="Office", approved=True)
        start = now() - timedelta(hours=4)
        for i, (company, title) in enumerate([
            (second, "Other employer"), (self.company, "Designer B"), (self.company, "Designer A"),
        ]):
            Job.objects.create(company=company, title=title, city="Berlin", country="DE",
                               employment="full", publish=start + timedelta(hours=i))

        self.assertEqual(self.titles(), ["Designer A", "Other employer", "Designer B"])
        self.assertEqual(self.titles(offset=1), ["Other employer", "Designer B"])
        self.assertEqual(self.titles(mode="latest"), ["Designer A", "Designer B", "Other employer"])
        self.profile.profession = "Designer"
        self.profile.save()
        self.user.refresh_from_db()
        self.assertEqual(self.titles(), ["Designer A", "Designer B", "Other employer"])

    def test_candidate_skill_and_start_date_are_soft_preferences(self):
        from django.utils.timezone import now

        self.profile.city = ""
        self.profile.preferences = {"skills": ["motion graphics"], "start": now().date().isoformat()}
        self.profile.save()
        self.a.description = "Production includes motion graphics and sound editing."
        self.a.immediate = True
        self.a.save()
        self.assertEqual(self.titles()[0], "Editor")
        self.assertEqual(self.titles(mode="latest")[0], "Designer")
        self.assertCountEqual(self.titles(), ["Designer", "Developer", "Editor"])

    def test_daily_digest_consent_explicit_interest_and_revocation(self):
        from datetime import date, timedelta
        from .discovery import feed
        from .models import Application

        def digest():
            return [j["title"] for j in self.api.get("/api/network/").data["daily"]]

        def consent(enabled):
            result = self.api.post("/api/privacy/", {"action": "daily", "enabled": enabled}, format="json")
            self.assertEqual(result.status_code, 200, result.data)

        self.assertEqual(digest(), [])
        self.profile.city = ""
        self.profile.save()
        self.user.refresh_from_db()
        Job.objects.filter(pk__in=[self.a.pk, self.b.pk]).update(industry="Media")
        Signal.objects.create(profile=self.profile, kind="like", job=self.a)
        Application.objects.create(job=self.a, candidate=self.user, anonymous=True, snapshot={})
        for i in range(10):
            Job.objects.create(company=self.company, employment="full", salary=50000,
                               title=f"Role {i}", city="Bonn", country="DE")
        consent(True)
        today = digest()
        self.assertEqual(today, digest())
        self.assertEqual(len(today), 3)
        self.assertEqual(today[0], "Developer")
        self.assertNotIn("Editor", today)
        selections = {
            tuple(j["id"] for j in feed(self.profile, {}, digest_day=date(2026, 1, 1) + timedelta(days=n)))
            for n in range(4)
        }
        self.assertGreater(len(selections), 1)
        consent(False)
        self.assertFalse(digest())
        consent(True)
        self.profile.blocked.add(self.company)
        self.assertFalse(digest())

    def test_radius_edge_and_comparable_salary(self):
        from math import radians
        edge = 6371 * radians(52.51 - 52.4)
        self.assertCountEqual(self.titles(lat=52.4, lon=13.4, radius=edge), ["Developer","Editor"])
        self.assertEqual(self.titles(lat=52.4, lon=13.4, radius=edge-.001), ["Developer"])
        Job.objects.filter(pk=self.a.pk).update(period="month", salary=69000)
        self.assertEqual(self.titles(salary=69000, currency="EUR", period="year"), ["Developer"])
        self.assertEqual(self.titles(salary=69001, currency="EUR", period="year"), [])
        self.assertEqual(self.titles(salary=69000, period="year"), [])
        self.assertEqual(self.titles(salary=69000, currency="CHF"), [])
        self.assertEqual(self.api.get("/api/jobs/?salary=-1&currency=EUR&period=year").status_code, 400)

    def test_popular_window_private_counts_and_eligibility(self):
        from datetime import timedelta
        from django.utils.timezone import now
        def popular():
            return self.api.get("/api/network/").data["popular"]

        Job.objects.filter(pk__in=[self.a.pk, self.b.pk]).update(public_likes=True)
        for job in [self.a, self.b, self.c]:
            Signal.objects.create(profile=self.profile, job=job, kind="like")
        Signal.objects.filter(job=self.b).update(created=now()-timedelta(days=8))
        self.assertEqual(self.titles(mode="trending")[0], "Editor")
        self.assertEqual(popular(), [{"id_company":self.company.pk,"name":"Studio","fans":1}])
        Job.objects.filter(pk=self.a.pk).update(suspended=True)
        self.assertEqual(popular(), [])
        Job.objects.filter(pk=self.a.pk).update(suspended=False)
        self.profile.blocked.add(self.company)
        self.assertEqual(popular(), [])
        self.assertEqual(self.titles(mode="trending"), [])

    def test_deadlines_opt_in_revoke_and_application(self):
        from datetime import timedelta
        from django.utils.timezone import now
        from .models import Application
        def reminders():
            return [r["id"] for r in self.api.get("/api/network/").data["deadlines"]]
        def consent(enabled):
            result = self.api.post("/api/privacy/", {"action":"deadlines","enabled":enabled}, format="json")
            self.assertEqual(result.data["deadlines"], enabled)

        for job, days in [(self.a,3),(self.b,8),(self.c,-1)]:
            Signal.objects.create(profile=self.profile, job=job, kind="save", folder="Watch")
            Job.objects.filter(pk=job.pk).update(expires=now()+timedelta(days=days))
        self.assertEqual(reminders(), [])
        consent(True)
        self.assertEqual(reminders(), [self.a.pk])
        consent(False)
        self.assertEqual(reminders(), [])
        consent(True)
        Application.objects.create(job=self.a, candidate=self.user, anonymous=True, snapshot={})
        self.assertEqual(reminders(), [])

    def test_industry_learning_opt_in_reset_and_identity_invariance(self):
        def learning(enabled):
            result = self.api.post("/api/privacy/", {"action":"learning","enabled":enabled}, format="json")
            self.assertEqual(result.data["learning"], enabled)

        Job.objects.filter(pk__in=[self.a.pk,self.b.pk]).update(industry="Design")
        Job.objects.filter(pk=self.c.pk).update(industry="Engineering")
        self.profile.city = ""
        self.profile.save()
        self.user.refresh_from_db()
        baseline = ["Designer", "Developer", "Editor"]
        old = Signal.objects.create(profile=self.profile, job=self.a, kind="like")
        self.assertEqual(self.titles(), baseline)
        learning(True)
        self.assertEqual(self.titles(), baseline)
        old.delete()
        Signal.objects.create(profile=self.profile, job=self.a, kind="like")
        self.assertEqual(self.titles()[0], "Developer")
        self.assertEqual(self.titles(mode="latest"), baseline)
        self.profile.preferences = {"first_name":"Marie","last_name":"Muster","phone":"123"}
        self.profile.visibility = "anonymous"
        self.profile.save()
        self.user.refresh_from_db()
        self.assertEqual(self.titles()[0], "Developer")
        learning(False)
        self.assertEqual(self.titles(), baseline)
        learning(True)
        self.assertEqual(self.titles(), baseline)
        Signal.objects.create(profile=self.profile, job=self.c, kind="like")
        Signal.objects.create(profile=self.profile, job=self.a, kind="skip")
        self.assertEqual(self.titles(), ["Designer", "Developer"])
        self.assertEqual(self.api.post("/api/reset/", {"consent":True}, format="json").status_code,204)
        self.assertEqual(self.titles(), baseline)

    def test_reset_preserves_saved_jobs_and_applications_without_learning_from_them(self):
        from .models import Application

        Job.objects.filter(pk__in=[self.a.pk, self.b.pk]).update(industry="Media")
        self.profile.city = ""
        self.profile.save()
        self.user.refresh_from_db()
        consent = self.api.post("/api/privacy/", {"action": "learning", "enabled": True}, format="json")
        self.assertTrue(consent.data["learning"])
        bookmark = Signal.objects.create(profile=self.profile, kind="save", job=self.a, folder="Later")
        application = Application.objects.create(job=self.a, candidate=self.user, anonymous=True, snapshot={})
        self.assertEqual(self.titles(), ["Developer", "Designer"])

        reset = self.api.post("/api/reset/", {"consent": True}, format="json")
        self.assertEqual(reset.status_code, 204)
        self.assertTrue(self.api.get("/api/privacy/").data["learning"])
        self.assertTrue(Signal.objects.filter(pk=bookmark.pk, folder="Later").exists())
        self.assertTrue(Application.objects.filter(pk=application.pk).exists())
        self.assertEqual(self.titles(), ["Designer", "Developer"])
