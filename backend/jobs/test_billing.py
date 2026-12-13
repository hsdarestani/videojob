import os
import hmac
import json
import time
from unittest.mock import patch
from urllib.parse import parse_qs

from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from .models import User, Profile, Company, Membership, Subscription, BillingEvent


@override_settings(DEV=True, SANDBOX=False)
@patch.dict(os.environ, VJ_BILLING_TEST="1", VJ_STRIPE_KEY="sk_test_fixture",
            VJ_STRIPE_HOOK="whsec_fixture", VJ_CHECKOUT_ORIGIN="https://example.invalid",
            VJ_CANDIDATE_PRICE="price_candidate", VJ_EMPLOYER_PRICE="price_employer")
class BillingTests(TestCase):
    def setUp(self):
        # Django rolls back database fixtures, not the shared throttle cache.
        # Isolate test cases without weakening the application rate limits.
        from django.core.cache import cache
        cache.clear()
        self.addCleanup(cache.clear)
        self.c, self.e, self.other = [APIClient() for _ in range(3)]
        self.co = Company.objects.create(approved=True, name="Test")
        for i, client in enumerate((self.c, self.e, self.other)):
            u = User.objects.create_user(username=str(i))
            Profile.objects.create(user=u, role="employer" if i else "candidate", adult=True)
            if i:
                Membership.objects.create(company=self.co, user=u, owner=i == 1)
            client.force_authenticate(user=u)
        self.path = "/api/billing/?company=" + str(self.co.pk)

    @override_settings(SANDBOX=True)
    @patch("jobs.billing_gateway.HTTPSConnection")
    def test_isolation(self, connection):
        self.assertEqual(self.e.post(self.path, {"consent": True}, format="json").status_code, 404)
        connection.assert_not_called()

    @patch("jobs.billing_gateway.HTTPSConnection")
    def test_checkout(self, connection):
        response = connection.return_value.getresponse.return_value
        response.status = 200
        response.read.return_value = b'{"url":"https://checkout.stripe.com/x","livemode":false}'
        self.assertEqual(self.other.get(self.path).status_code, 404)
        self.assertEqual(self.c.get(self.path).status_code, 403)
        self.assertEqual(self.e.post(self.path, {}, format="json").status_code, 403)
        for _ in range(2):
            result = self.e.post(self.path, {"consent": True, "price": "override"}, format="json")
            self.assertEqual(result.status_code, 200)
        order = Subscription.objects.get()
        for call in connection.return_value.request.call_args_list:
            self.assertEqual(call.args[3]["Idempotency-Key"], str(order.pk))
            self.assertEqual(parse_qs(call.args[2])["line_items[0][price]"], ["price_employer"])

    def event(self, obj, key="evt_1", kind="invoice.paid", age=0, secret=b"whsec_fixture"):
        raw = json.dumps({"id": key, "type": kind, "livemode": False,
                          "api_version": "2024-06-20", "data": {"object": obj}}).encode()
        timestamp = str(int(time.time()) - age)
        digest = hmac.new(secret, timestamp.encode()+b"."+raw, "sha256").hexdigest()
        return APIClient().post("/api/billing/webhook/", raw, content_type="application/json",
                                HTTP_STRIPE_SIGNATURE=f"t={timestamp},v1={digest}").status_code

    def test_ledger(self):
        order = Subscription.objects.create(company=self.co, price="price_employer")
        metadata = {"videojob": str(order.pk)}
        line = {"price": {"id": "price_wrong"}, "quantity": 1,
                "type": "subscription", "period": {"end": int(time.time())+600}}
        obj = {"subscription_details": {"metadata": metadata}, "subscription": "sub_X",
               "lines": {"has_more": False, "data": [line]}, "status": "paid",
               "paid_out_of_band": False, "id": "in_1", "currency": "eur", "amount_paid": 123,
               "hosted_invoice_url": "https://invoice.stripe.com/test"}
        self.assertEqual(self.event(obj), 400)
        line["price"]["id"] = order.price
        self.assertEqual(self.event(obj, age=3600), 400)
        self.assertEqual(self.event(obj, secret=b"invalid"), 400)
        self.assertFalse(BillingEvent.objects.exists())
        for _ in range(2):
            self.assertEqual(self.event(obj), 204)
        self.assertEqual(BillingEvent.objects.count(), 1)
        self.assertTrue(self.e.get(self.path).data["until"])
        self.assertFalse(self.c.get("/api/billing/").data["invoices"])
        self.assertEqual(self.event({"id": "sub_X", "metadata": metadata},
                                    "evt_2", "customer.subscription.deleted"), 204)
        obj["id"] = "in_2"
        self.assertEqual(self.event(obj, "evt_3"), 204)
        self.assertFalse(self.e.get(self.path).data["until"])
        self.assertEqual(len(self.e.get(self.path).data["invoices"]), 2)

    def test_staff_scopes_and_currency_totals(self):
        from django.contrib.auth.models import Permission
        staff = User.objects.create_user(username="operations", is_staff=True)
        self.client.force_login(staff)
        path = "/admin/jobs/billingevent/"
        self.assertEqual(self.client.get(path).status_code, 403)
        order = Subscription.objects.create(company=self.co, price="price_employer")
        for i, currency in enumerate(("eur", "eur", "chf")):
            BillingEvent.objects.create(subscription=order, event=f"evt_{i}", invoice=f"in_{i}",
                                        amount_minor=100, currency=currency,
                                        hosted="https://invoice.stripe.com/private")
        staff.user_permissions.add(Permission.objects.get(codename="view_billingevent"))
        result = self.client.get(path)
        self.assertContains(result, "EUR · 200")
        self.assertContains(result, "CHF · 100")
        self.assertNotContains(result, "Active accounts")
        self.assertNotContains(self.client.get(path + str(BillingEvent.objects.first().pk)
                                               + "/change/"), "invoice.stripe.com")
        staff.user_permissions.add(Permission.objects.get(codename="view_profile"))
        self.assertContains(self.client.get(path), "employer · 2")
        self.assertEqual(self.client.post(path + "add/", {}).status_code, 403)

    @patch.dict(os.environ, VJ_TEST_FREE_POSTINGS="0", VJ_POSTING_PRICE="price_post")
    @patch("jobs.billing_gateway.HTTPSConnection")
    def test_paid_posting(self, connection):
        from .billing_models import PostingCredit
        from uuid import uuid4
        response = connection.return_value.getresponse.return_value
        response.status = 200
        response.read.return_value = b'{"url":"https://checkout.stripe.com/x","livemode":false}'
        path = self.path.replace("billing/", "plan/buy/")
        body = {"consent":True, "attempt":str(uuid4())}
        self.assertEqual(self.other.post(path, body, format="json").status_code, 404)
        self.assertEqual(self.e.post(path, body, format="json").status_code, 200)
        params = parse_qs(connection.return_value.request.call_args.args[2])
        self.assertEqual(params["line_items[0][price]"], ["price_post"])
        self.assertEqual(params["mode"], ["payment"])
        obj = dict(payment_intent="pi_test", mode="payment", payment_status="paid",
                   amount_total=1, metadata={"posting":"invalid"})
        kind = "checkout.session.completed"
        self.assertEqual(self.event(obj, kind=kind), 400)
        obj["metadata"]["posting"] = params["metadata[posting]"][0]
        self.assertEqual(self.event(obj, kind=kind), 204)
        self.assertEqual(self.event(obj, kind=kind), 204)
        self.assertEqual(PostingCredit.objects.get().company, self.co)
        payload = dict(company=self.co.pk, title="Engineer", city="Kiel",
                       employment="full", description="Testing", country="DE")
        for code in (201, 403):
            self.assertEqual(self.e.post("/api/jobs/", payload, format="json").status_code, code)

    @patch.dict(os.environ, VJ_TEST_FREE_POSTINGS="0", VJ_POSTING_PRICE="price_post")
    def test_one_off_full_refund_replay_and_order(self):
        from django.core import signing
        from uuid import uuid4
        from .billing_models import PostingCredit, PaymentState

        def paid(payment):
            return dict(payment_intent=payment, mode="payment", payment_status="paid",
                        amount_total=100, metadata={"posting": signing.Signer(salt="posting").sign_object(
                            [self.co.pk, "price_post", str(uuid4())])})

        a, b = paid("pi_first"), paid("pi_second")
        kind = "checkout.session.completed"
        self.assertEqual(self.event(a, kind=kind), 204)
        self.assertEqual(self.e.get(self.path.replace("billing/", "plan/")).data["credits"], 1)
        for obj in (a, b):
            for _ in range(2):
                self.assertEqual(self.event({"payment_intent": obj["payment_intent"], "refunded": True},
                                            kind="charge.refunded"), 204)
                self.assertEqual(self.event(obj, kind=kind), 204)
        self.assertEqual(PostingCredit.objects.count(), 1)
        self.assertIsNotNone(PostingCredit.objects.get().refunded)
        self.assertEqual(PaymentState.objects.filter(refunded__isnull=False).count(), 2)
        self.assertEqual(self.e.get(self.path.replace("billing/", "plan/")).data["credits"], 0)

    @patch("jobs.billing_gateway.HTTPSConnection")
    def test_cancel(self, connection):
        from django.utils.timezone import now
        from datetime import timedelta
        order = Subscription.objects.create(company=self.co, price="price_employer",
            provider_ref="sub_ref", paid_until=now()+timedelta(days=1))
        response = connection.return_value.getresponse.return_value
        response.status = 200
        response.read.return_value = b'{"id":"sub_ref","status":"canceled","livemode":false}'
        data = {"action":"cancel","subscription":str(order.pk),"consent":True}
        self.assertEqual(self.other.post(self.path, data, format="json").status_code, 404)
        connection.assert_not_called()
        self.assertEqual(self.e.post(self.path, data, format="json").status_code, 202)
        self.assertEqual(connection.return_value.request.call_args.args[:2],
                         ("DELETE", "/v1/subscriptions/sub_ref"))
        self.assertFalse(Subscription.objects.get().ended)

    def test_premium_refund(self):
        from django.utils.timezone import now
        from datetime import timedelta
        from .serializers import Organization
        order = Subscription.objects.create(company=self.co, price="price_employer",
            provider_ref="sub_ref", paid_until=now()+timedelta(days=1))
        BillingEvent.objects.create(subscription=order, invoice="in_test", event="evt_orig")
        self.assertTrue(Organization(self.co).data["premium"])
        for _ in range(2):
            self.assertEqual(self.event({"invoice":"in_test", "refunded":True}, kind="charge.refunded"), 204)
        self.assertFalse(Organization(self.co).data["premium"])
