from datetime import timedelta
import os
from unittest.mock import patch
from django.test import TestCase, TransactionTestCase, override_settings, skipUnlessDBFeature
from django.utils.timezone import now
from rest_framework.test import APIClient
from .models import User, Membership, Profile, Company, Job
from .billing_models import Voucher, PostingPackage, PostingUse, PostingCredit
from .entitlements import consume


def account(name, company=None, owner=True):
    u = User.objects.create_user(username=name)
    Profile.objects.create(user=u, adult=True, role="employer" if company else "candidate")
    if company:
        Membership.objects.create(user=u, company=company, owner=owner)
    client = APIClient()
    client.force_authenticate(user=u)
    return client


@override_settings(DEV=True, SANDBOX=False)
@patch.dict(os.environ, VJ_TEST_FREE_POSTINGS="1")
class Entitlements(TestCase):
    def setUp(self):
        self.co = Company.objects.create(approved=True, name="Test")
        self.c = account("owner", self.co)
        self.path = f"/api/plan/?company={self.co.pk}"
        self.payload = dict(company=self.co.pk, title="Engineer", city="Kiel",
                            employment="full", description="Testing", country="DE")

    def test_limit_redemption_and_rollback(self):
        self.assertEqual(account("basic").get("/api/plan/").data, {"tier": "basic"})
        self.assertEqual(account("member", self.co, False).get(self.path).status_code, 404)
        def publish():
            return self.c.post("/api/jobs/", self.payload, format="json").status_code
        self.assertEqual(publish(), 201)
        consume(Job.objects.get(), User.objects.get(username="owner"))
        self.assertEqual(publish(), 403)
        self.assertEqual(Job.objects.count(), 1)
        voucher = Voucher.objects.create(enabled=True, capacity=1, code="T",
                                         expires=now()+timedelta(days=1))
        for _ in range(2):
            self.assertEqual(self.c.post(self.path, {"code":"T"}).data["credits"], 1)
        voucher.refresh_from_db()
        self.assertEqual(voucher.redeemed, 1)
        self.assertEqual(publish(), 201)
        self.assertEqual(publish(), 403)
        self.assertTrue(PostingCredit.objects.get().spent)
        voucher.expires = now()
        voucher.save()
        self.assertEqual(self.c.post(self.path, {"code":"T"}).status_code, 400)
        contract = PostingPackage.objects.create(company=self.co, contract="test",
                                                 extra=1, expires=now()+timedelta(days=1))
        self.assertEqual(publish(), 403)
        contract.approved = True
        contract.save()
        self.assertEqual(publish(), 201)
        self.assertEqual(publish(), 403)
        self.assertEqual(PostingUse.objects.count(), 3)


@override_settings(DEV=True, SANDBOX=False)
class Contention(TransactionTestCase):
    @skipUnlessDBFeature("has_select_for_update")
    @patch.dict(os.environ, VJ_TEST_FREE_POSTINGS="0")
    def test_concurrent_redemption(self):
        from concurrent.futures import ThreadPoolExecutor
        from django.db import connections
        from threading import Barrier
        gate = Barrier(2)
        Voucher.objects.create(code="race", enabled=True, expires=now()+timedelta(days=1), capacity=1)
        companies = [Company.objects.create(name=str(i), approved=True) for i in range(2)]
        clients = [(account(co.name, co), co.pk) for co in companies]
        def redeem(pair):
            client, pk = pair
            try:
                gate.wait(timeout=10)
                return client.post(f"/api/plan/?company={pk}", {"code":"race"}).status_code
            finally:
                connections.close_all()
        with ThreadPoolExecutor(2) as pool:
            self.assertEqual(sorted(pool.map(redeem, clients)), [200, 400])
        self.assertEqual(PostingCredit.objects.count(), 1)
