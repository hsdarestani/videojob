from uuid import uuid4
from django.test import TestCase, override_settings
from . import test_hiring
from .models import DemoIdentity, Subscription, IdentityCheck
from .billing_models import PostingCredit, VideoBoost
from .demo_commerce import DemoIdentityAdmin
from django.contrib import admin
from django.test import RequestFactory
from django.contrib.auth.models import User


class DemoWorkflows(TestCase):
    setUp = test_hiring.HiringTests.setUp
    user = test_hiring.HiringTests.user
    application = test_hiring.HiringTests.application
    api = test_hiring.HiringTests.api

    @override_settings(DEV=False)
    def test_public_backend_denies_simulation_endpoints(self):
        for path in ("/api/demo-commerce/", "/api/demo-identity/"):
            with self.subTest(path=path):
                self.assertEqual(self.c.get(path).status_code, 403)

    def test_demo_purchase_lifecycle(self):
        path = f"/api/demo-commerce/?company={self.org.pk}"
        attempt = str(uuid4())
        data = {"action":"checkout","product":"employer","attempt":attempt,"consent":True}
        result = self.e.post(path, data, format="json")
        self.assertEqual(result.status_code, 200, result.data)
        purchase = result.data["purchases"][0]
        self.assertEqual(len(self.e.post(path,data,format="json").data["purchases"]),1)
        pk = str(purchase["id"])
        renewal = dict(action="renew",purchase=pk,attempt=str(uuid4()),consent=True)
        row = self.e.post(path, renewal, format="json").data["purchases"][0]
        self.assertEqual(len(row["invoices"]),2)
        self.assertEqual(len(self.e.post(path,renewal,format="json").data["purchases"][0]["invoices"]),2)
        refund = dict(action="refund",purchase=pk,invoice=str(row["invoices"][0]["id"]),consent=True)
        self.assertFalse(self.e.post(path,refund,format="json").data["purchases"][0]["active"])
        self.assertFalse(self.e.post(path,dict(action="cancel",purchase=pk,consent=True),format="json").data["purchases"][0]["active"])
        for product in ("boost","posting","company","ai"):
            result = self.e.post(path,dict(action="checkout",product=product,attempt=str(uuid4()),job=self.job.pk,consent=True),format="json")
            self.assertEqual(result.status_code,200,result.data)
        self.assertFalse(Subscription.objects.exists())
        self.assertFalse(PostingCredit.objects.exists())
        self.assertFalse(VideoBoost.objects.exists())
        self.assertEqual(self.c.get(path).status_code,403)
        self.assertEqual(self.c.post("/api/demo-commerce/",dict(action="checkout",product="candidate",attempt=str(uuid4()),consent=True),format="json").status_code,200)

    def test_demo_identity_lifecycle(self):
        path="/api/demo-identity/"
        self.assertEqual(self.c.post(path,dict(action="submit",scenario="match",consent=True),format="json").data["state"],"pending")
        request=RequestFactory().post("/")
        request.user=User.objects.create_superuser("demo-reviewer")
        reviewer=DemoIdentityAdmin(DemoIdentity,admin.site)
        reviewer.approve_demo(request,DemoIdentity.objects.all())
        self.assertEqual(self.c.get(path).data["state"],"approved")
        reviewer.revoke_demo(request,DemoIdentity.objects.all())
        self.assertEqual(self.c.get(path).data["state"],"revoked")
        self.c.post(path,dict(action="submit",scenario="mismatch",consent=True),format="json")
        reviewer.reject_demo(request,DemoIdentity.objects.all())
        self.assertEqual(self.c.get(path).data["state"],"rejected")
        self.assertFalse(IdentityCheck.objects.exists())
