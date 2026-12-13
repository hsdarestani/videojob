"""Contract fixtures exercise real adapters up to their HTTPS transport."""

import json
import os
from unittest.mock import patch

from django.test import TestCase
from django.core.cache import cache
from rest_framework.test import APIClient

from . import ai_gateway as gateway
from .ai_models import AIAttempt, AIBudget
from .models import User, Profile, Application, Company, Job, Membership, Audit


def openai(result):
    return {
        "choices": [
            {"message": {"content": json.dumps(result)}, "finish_reason": "stop"}
        ],
        "usage": {"prompt_tokens": 25, "completion_tokens": 13},
    }


class AssistantTests(TestCase):
    def setUp(self):
        cache.clear()
        self.policy = {
            "version": "draft",
            "attempts_per_user": 5,
            "applications_per_user": 2,
            "daily_micros": 4000,
            "providers": [
                {"vendor": "openai", "model": "one", "reserve_micros": 1000},
                {"vendor": "anthropic", "model": "two", "reserve_micros": 2000},
            ],
        }
        env = patch.dict(
            os.environ,
            VJ_AI_POLICY=json.dumps(self.policy),
            VJ_AI_OPENAI_KEY="fixture",
            VJ_AI_ANTHROPIC_KEY="fixture",
        )
        env.start()
        self.addCleanup(env.stop)
        self.example = {"text": "Draft", "reasons": ["Relevant skill"]}
        provider = patch("jobs.ai_gateway.post", return_value=openai(self.example))
        self.post = provider.start()
        self.addCleanup(provider.stop)
        self.candidate, self.other, self.employer = [
            User.objects.create_user(username=str(i)) for i in range(3)
        ]
        for actor in (self.candidate, self.other, self.employer):
            Profile.objects.create(
                user=actor,
                adult=True,
                consent_version="test",
                role="employer" if actor == self.employer else "candidate",
            )
        self.org = Company.objects.create(approved=True, name="Cafe")
        self.job = Job.objects.create(
            company=self.org, title="Barista", description="Coffee"
        )
        self.client = APIClient()
        self.client.force_authenticate(self.candidate)
        self.params = dict(
            policy=gateway.policy().revision,
            consent=True,
            locale="de",
            purpose="career",
            excerpt="Baking and hospitality",
        )

    def draft(self, **kw):
        return self.client.post("/api/ai/draft/", {**self.params, **kw}, format="json")

    def test_ai_boundaries(self):
        self.assertEqual(self.draft(consent=False).status_code, 403)
        self.assertEqual(self.draft(consent=1).status_code, 403)
        self.assertEqual(self.draft(policy="superseded").status_code, 403)
        self.assertEqual(self.draft(excerpt="info@example.invalid").status_code, 400)
        self.assertEqual(self.draft(excerpt="Phone +49 1234 56789").status_code, 400)
        self.assertEqual(self.draft(purpose="fraud", job=self.job.pk).status_code, 403)
        with self.settings(SANDBOX=True):
            self.assertFalse(self.client.get("/api/ai/options/").data["enabled"])
            self.assertEqual(self.draft().status_code, 403)
        with patch.dict(os.environ, VJ_AI_ANTHROPIC_KEY=""):
            self.assertEqual(self.draft().status_code, 403)
        with patch.dict(os.environ, VJ_AI_POLICY='{"version":"incomplete"}'):
            self.assertEqual(self.draft().status_code, 403)
        Profile.objects.filter(user=self.candidate).update(adult=False)
        self.assertEqual(self.draft().status_code, 403)
        self.client.force_authenticate(None)
        self.assertEqual(self.draft().status_code, 403)
        self.post.assert_not_called()
        self.assertFalse(AIAttempt.objects.exists())

    def test_ai_fallback(self):
        success = {
            "stop_reason": "end_turn",
            "content": [{"type": "text", "text": json.dumps(self.example)}],
            "usage": {"input_tokens": 50, "output_tokens": 9},
        }
        self.post.side_effect = [gateway.Unavailable, success]
        result = self.draft()
        self.assertEqual(result.status_code, 200)
        self.assertTrue(result.data["requires_review"])
        self.assertEqual(self.post.call_args_list[0].args[0], "api.openai.com")
        self.assertEqual(self.post.call_args_list[1].args[0], "api.anthropic.com")
        self.assertEqual(AIBudget.objects.get().reserved_micros, 3000)
        self.assertEqual(AIAttempt.objects.get(state="pending").input_tokens, 50)
        self.assertEqual(AIAttempt.objects.get(state="unavailable").vendor, "openai")
        self.assertEqual(Audit.objects.filter(action="ai.consent").count(), 2)
        usage = self.client.get("/api/ai/usage/").data["attempts"]
        self.assertEqual(len(usage), 2)
        self.assertNotIn(self.params["excerpt"], str(usage))
        self.client.force_authenticate(self.other)
        self.assertFalse(self.client.get("/api/ai/usage/").data["attempts"])
        self.post.side_effect = gateway.Unavailable
        self.assertEqual(self.draft().status_code, 429)
        self.assertEqual(AIBudget.objects.get().reserved_micros, 4000)
        self.assertEqual(self.post.call_count, 3)

    def test_ai_refusal(self):
        for result in [
            openai({**self.example, "action": "reject"}),
            openai({"text": "x", "reasons": []}),
            {"choices": []},
            {"choices": [{"finish_reason": "stop", "message": {"refusal": "safety"}}]},
        ]:
            self.post.return_value = result
            response = self.draft()
            self.assertEqual(response.status_code, 503)
            self.assertEqual(response.data, {"detail": "unavailable"})
        self.assertEqual(self.post.call_count, 4)
        self.assertEqual(AIAttempt.objects.filter(state="invalid").count(), 4)

    def test_ai_approval(self):
        data = {"applications_per_day": 1}
        self.assertEqual(
            self.client.patch("/api/ai/options/", data, format="json").status_code, 200
        )
        kwargs = dict(job=self.job.pk, purpose="application")
        proposal = self.draft(**kwargs)
        url = f"/api/ai/{proposal.data['id']}/review/"
        self.assertEqual(self.draft(**kwargs).status_code, 429)
        self.client.force_authenticate(self.other)
        self.assertEqual(
            self.client.post(url, {"decision": "approved"}).status_code, 404
        )
        self.client.force_authenticate(self.candidate)
        self.candidate.profile.blocked.add(self.org)
        self.assertEqual(
            self.client.post(url, {"decision": "approved"}).status_code, 404
        )
        self.assertEqual(self.draft(**kwargs).status_code, 404)
        self.candidate.profile.blocked.clear()
        self.assertEqual(self.client.post(url, {"decision": "edited"}).status_code, 204)
        self.assertEqual(
            self.client.post(url, {"decision": "approved"}).status_code, 404
        )
        self.assertEqual(AIAttempt.objects.get().state, "edited")
        self.assertFalse(Application.objects.exists())
        self.post.assert_called_once()

    def test_ai_cv_review_stays_private_until_separate_approval(self):
        result = self.draft(purpose="cv")
        self.assertEqual(result.status_code, 200, result.data)
        self.assertEqual(self.client.post(f"/api/ai/{result.data['id']}/review/", {"decision":"edited"}, format="json").status_code, 204)
        self.assertFalse(Profile.objects.get(user=self.candidate).preferences)
        response = self.client.post("/api/cvs/", {"action":"create","title":"Reviewed CV","body":"Edited qualifications"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        row = response.data[0]
        self.assertFalse(row["approved"])
        self.assertEqual(self.client.post("/api/cvs/", {"action":"use","id":row["id"],"consent":True}, format="json").status_code, 403)
        self.assertEqual(self.client.post("/api/cvs/", {"action":"approve","id":row["id"],"consent":True}, format="json").status_code, 200)
        self.assertEqual(self.client.post("/api/cvs/", {"action":"use","id":row["id"],"consent":True}, format="json").status_code, 200)
        self.assertEqual(Profile.objects.get(user=self.candidate).preferences["cv"], "Edited qualifications")
        self.assertFalse(Application.objects.exists())

    def test_ai_coaching_and_alternatives_are_private_advice(self):
        for purpose, decision in (("career","edited"),("interview","discarded"),("alternatives","approved")):
            response = self.draft(purpose=purpose)
            self.assertEqual(response.status_code, 200, response.data)
            self.assertTrue(response.data["requires_review"])
            self.assertEqual(self.client.post(f"/api/ai/{response.data['id']}/review/", {"decision":decision}, format="json").status_code, 204)
        self.assertFalse(Profile.objects.get(user=self.candidate).preferences)
        self.assertFalse(Application.objects.exists())
        self.assertEqual(AIAttempt.objects.count(),3)
        self.assertNotIn("Baking and hospitality",str(self.client.get("/api/ai/usage/").data))

    def test_ai_provenance(self):
        self.post.return_value = openai(
            {"fields": [{"field": "skills", "quote": "hospitality"}]}
        )
        draft = self.draft(purpose="parse")
        self.assertEqual(draft.data["fields"][0]["start"], 11)
        self.assertEqual(self.draft(purpose="parse", excerpt="other").status_code, 503)
        self.assertFalse(self.candidate.profile.preferences)

    def test_ai_employer(self):
        data = dict(purpose="vacancy", company=self.org.pk)
        self.assertEqual(self.draft(**data).status_code, 403)
        self.client.force_authenticate(self.employer)
        self.assertEqual(self.draft(**data).status_code, 404)
        Membership.objects.create(user=self.employer, company=self.org)
        self.assertEqual(self.draft(**data).status_code, 200)
        self.assertEqual(Job.objects.count(), 1)
        self.employer.is_superuser = self.employer.is_staff = True
        self.employer.save()
        self.post.return_value = openai(
            {"flag": True, "reasons": ["Request for payment"]}
        )
        result = self.draft(purpose="fraud", job=self.job.pk)
        self.assertTrue(result.data["flag"])
        self.job.refresh_from_db()
        self.assertFalse(self.job.suspended)

    def test_ai_fairness(self):
        # Counterfactual request parity. Live outcome audits still require approved providers.
        for actor, name, permits in [
            (self.candidate, "Hanna", ["AT"]),
            (self.other, "Tariq", ["DE"]),
        ]:
            actor.profile.preferences = {
                "first_name": name,
                "permits": permits,
                "cv": "secret",
            }
            actor.profile.save()
            self.client.force_authenticate(actor)
            self.assertEqual(
                self.draft(purpose="fit", job=self.job.pk).status_code, 200
            )
        one, two = self.post.call_args_list
        self.assertEqual(one, two)
        self.assertNotIn("secret", str(one))

    @patch.dict(os.environ, VJ_TEST_PREMIUM_VARIANTS="1", VJ_BILLING_TEST="1",
                VJ_STRIPE_KEY="sk_test_fixture", VJ_STRIPE_HOOK="whsec_fixture",
                VJ_CHECKOUT_ORIGIN="https://example.invalid")
    def test_variant_entitlement(self):
        from .models import Subscription
        from django.utils.timezone import now
        from datetime import timedelta
        with self.settings(DEV=True, SANDBOX=False):
            args = dict(job=self.job.pk, purpose="variant")
            self.assertEqual(self.draft(**args).status_code, 429)
            order = Subscription.objects.create(candidate=self.candidate.profile, price="price_test",
                    paid_until=now()+timedelta(days=1), provider_ref="sub_test")
            self.assertEqual(self.draft(**args).status_code, 200)
            self.assertEqual(self.draft(**args).status_code, 429)
            self.assertEqual(self.post.call_count, 1)
            order.ended = True
            order.save()
            with patch.dict(os.environ, VJ_TEST_PREMIUM_VARIANTS="2"):
                self.assertEqual(self.draft(**args).status_code, 429)
